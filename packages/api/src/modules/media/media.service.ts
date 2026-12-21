import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma.service';
import { Client as MinioClient } from 'minio';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { createReadStream, createWriteStream } from 'fs';
import { mkdir, rename, stat, unlink } from 'fs/promises';
import { basename, dirname, resolve, sep } from 'path';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';
import type { CreateMediaAssetDto, MediaAsset, PresignedUpload } from '@cewers/shared';

@Injectable()
export class MediaService implements OnModuleInit {
  private readonly logger = new Logger(MediaService.name);
  private readonly minio: MinioClient;
  private readonly presignClient: MinioClient;
  private readonly bucket: string;
  private readonly endpoint: string;
  private readonly localMode: boolean;
  private readonly localDir: string;
  private readonly signingSecret: string;
  private readonly publicApiUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    const useSsl = this.config.get<string>('MINIO_USE_SSL', 'false') === 'true';
    this.minio = new MinioClient({
      endPoint: this.config.get<string>('MINIO_ENDPOINT', 'localhost'),
      port: parseInt(this.config.get<string>('MINIO_PORT', '9000'), 10),
      useSSL: useSsl,
      accessKey: this.config.get<string>('MINIO_ACCESS_KEY', 'cewers_minio'),
      secretKey: this.config.get<string>('MINIO_SECRET_KEY', 'cewers_minio_secret'),
    });
    this.bucket = this.config.get<string>('MINIO_BUCKET', 'cewers-media');
    const publicEndpoint = this.config.get<string>('MINIO_PUBLIC_ENDPOINT', this.config.get<string>('MINIO_ENDPOINT', 'localhost'));
    const publicPort = parseInt(this.config.get<string>('MINIO_PUBLIC_PORT', this.config.get<string>('MINIO_PORT', '9000')), 10);
    const publicUseSsl = this.config.get<string>('MINIO_PUBLIC_USE_SSL', this.config.get<string>('MINIO_USE_SSL', 'false')) === 'true';
    this.presignClient = new MinioClient({
      endPoint: publicEndpoint,
      port: publicPort,
      useSSL: publicUseSsl,
      // Buckets are created in us-east-1. A fixed region avoids a public
      // getBucketRegion request before every presign and works behind Nginx.
      region: 'us-east-1',
      accessKey: this.config.get<string>('MINIO_ACCESS_KEY', 'cewers_minio'),
      secretKey: this.config.get<string>('MINIO_SECRET_KEY', 'cewers_minio_secret'),
    });
    this.endpoint = `${publicUseSsl ? 'https' : 'http'}://${publicEndpoint}:${publicPort}`;
    this.localMode = this.config.get<string>('MEDIA_STORAGE_DRIVER', 'local').toLowerCase() === 'local';
    this.localDir = resolve(this.config.get<string>('MEDIA_LOCAL_DIR', resolve(process.cwd(), 'storage', 'media')));
    this.signingSecret = this.config.get<string>('MEDIA_SIGNING_SECRET', this.config.get<string>('JWT_ACCESS_SECRET', 'cewers-development-media-secret'));
    this.publicApiUrl = this.config.get<string>('PUBLIC_API_URL', `http://localhost:${this.config.get<number>('API_PORT', 4000)}/api`).replace(/\/$/, '');
  }

  async onModuleInit() {
    if (this.localMode) {
      await mkdir(this.localDir, { recursive: true });
      this.logger.log(`Using local media storage at ${this.localDir}`);
      return;
    }
    try {
      const exists = await this.minio.bucketExists(this.bucket);
      if (!exists) {
        await this.minio.makeBucket(this.bucket, 'us-east-1');
        this.logger.log(`Created bucket ${this.bucket}`);
      }
    } catch (err: any) {
      this.logger.warn(`MinIO unavailable (${err.message}); media uploads will fail until it is running.`);
    }
  }

  /** Create a media asset record and return a short-lived URL for direct upload. */
  async createPresignedUpload(dto: CreateMediaAssetDto): Promise<PresignedUpload> {
    const ext = this.extensionForMime(dto.mimeType);
    if (!ext) throw new BadRequestException('Unsupported media type');
    const id = randomUUID();
    const storageKey = `media/${id}.${ext}`;
    const expiresSeconds = 900;

    const asset = await this.prisma.mediaAsset.create({
      data: {
        type: dto.type as any,
        storageKey,
        url: `${this.endpoint}/${this.bucket}/${storageKey}`,
        mimeType: dto.mimeType.toLowerCase(),
        sizeBytes: dto.sizeBytes,
        incidentId: null,
      },
    });

    try {
      if (dto.geo) await this.prisma.setGeo('MediaAsset', asset.id, 'geo', dto.geo.lng, dto.geo.lat);
      const expires = Math.floor(Date.now() / 1000) + expiresSeconds;
      const url = this.localMode
        ? this.signedUrl(asset.id, 'upload', expires)
        : await this.presignClient.presignedPutObject(this.bucket, storageKey, expiresSeconds);
      return { id: asset.id, storageKey, url, expiresAt: new Date(expires * 1000).toISOString() };
    } catch (error) {
      await this.prisma.mediaAsset.delete({ where: { id: asset.id } }).catch(() => undefined);
      throw new ServiceUnavailableException('Media storage is unavailable');
    }
  }

  /** Store an upload streamed through a signed local-development URL. */
  async uploadLocal(id: string, expires: number, signature: string, input: Readable): Promise<void> {
    if (!this.localMode) throw new NotFoundException('Media upload not found');
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('Media asset not found');
    this.assertSignature(id, 'upload', expires, signature);

    const filePath = this.localPath(asset.storageKey);
    const temporaryPath = `${filePath}.${randomUUID()}.upload`;
    let size = 0;
    await mkdir(dirname(filePath), { recursive: true });
    const meter = new Transform({
      transform: (chunk: Buffer, _encoding, callback) => {
        size += chunk.length;
        if (size > asset.sizeBytes) callback(new BadRequestException('Uploaded file exceeds its declared size'));
        else callback(null, chunk);
      },
    });

    try {
      await pipeline(input, meter, createWriteStream(temporaryPath, { flags: 'wx' }));
      if (size !== asset.sizeBytes) {
        throw new BadRequestException(`Uploaded size (${size}) does not match declared size (${asset.sizeBytes})`);
      }
      await rename(temporaryPath, filePath);
    } catch (error) {
      await unlink(temporaryPath).catch(() => undefined);
      throw error;
    }
  }

  /** Open an uploaded object after validating the signed local-development URL. */
  async openLocal(id: string, expires: number, signature: string) {
    if (!this.localMode) throw new NotFoundException('Media content not found');
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('Media asset not found');
    this.assertSignature(id, 'download', expires, signature);
    const filePath = this.localPath(asset.storageKey);
    const info = await stat(filePath).catch(() => null);
    if (!info?.isFile()) throw new NotFoundException('Uploaded media content not found');
    return {
      stream: createReadStream(filePath),
      size: info.size,
      mimeType: asset.mimeType,
      filename: basename(filePath),
    };
  }

  /** Get asset metadata and a fresh signed download URL. */
  async findOne(id: string): Promise<MediaAsset> {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('Media asset not found');
    return this.serialize(asset);
  }

  /** Get a short-lived download URL for a media asset. */
  async getDownloadUrl(id: string): Promise<{ url: string; expiresAt: string }> {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('Media asset not found');
    const expiresSeconds = 3600;
    const expires = Math.floor(Date.now() / 1000) + expiresSeconds;
    const url = this.localMode
      ? this.signedUrl(id, 'download', expires)
      : await this.presignClient.presignedGetObject(this.bucket, asset.storageKey, expiresSeconds);
    return { url, expiresAt: new Date(expires * 1000).toISOString() };
  }

  /** List orphaned media assets (not yet linked to an incident). */
  async findOrphans(): Promise<MediaAsset[]> {
    const assets = await this.prisma.mediaAsset.findMany({
      where: { incidentId: null },
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(assets.map((asset) => this.serialize(asset)));
  }

  private signedUrl(id: string, action: 'upload' | 'download', expires: number): string {
    const signature = this.signature(id, action, expires);
    return `${this.publicApiUrl}/media/content/${id}?expires=${expires}&signature=${encodeURIComponent(signature)}`;
  }

  private signature(id: string, action: string, expires: number): string {
    return createHmac('sha256', this.signingSecret).update(`${id}:${action}:${expires}`).digest('base64url');
  }

  private assertSignature(id: string, action: 'upload' | 'download', expires: number, signature: string) {
    const expected = this.signature(id, action, expires);
    const actualBuffer = Buffer.from(signature || '');
    const expectedBuffer = Buffer.from(expected);
    const valid = actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
    if (!Number.isSafeInteger(expires) || expires <= Math.floor(Date.now() / 1000) || !valid) {
      throw new UnauthorizedException('Invalid or expired media URL');
    }
  }

  private localPath(storageKey: string): string {
    const filePath = resolve(this.localDir, storageKey);
    if (!filePath.startsWith(`${this.localDir}${sep}`)) throw new BadRequestException('Invalid media storage key');
    return filePath;
  }

  private async serialize(asset: any): Promise<MediaAsset> {
    const geo = await this.prisma.getGeo('MediaAsset', asset.id, 'geo');
    const { url } = await this.getDownloadUrl(asset.id);
    return {
      id: asset.id,
      type: asset.type,
      storageKey: asset.storageKey,
      url,
      geo,
      createdAt: asset.createdAt.toISOString(),
    };
  }

  private extensionForMime(mime: string): string | undefined {
    const map: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/heic': 'heic',
      'video/mp4': 'mp4',
      'video/webm': 'webm',
      'video/3gpp': '3gp',
      'audio/mpeg': 'mp3',
      'audio/mp4': 'm4a',
      'audio/wav': 'wav',
      'audio/ogg': 'ogg',
    };
    return map[mime.toLowerCase()];
  }
}
