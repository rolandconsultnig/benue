import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Req, StreamableFile, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MediaType } from '@cewers/shared';
import { Capability } from '@cewers/shared';
import type { MediaAsset, PresignedUpload } from '@cewers/shared';
import { MediaService } from './media.service';
import { CreateMediaAssetDto } from './dto/media.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CapabilitiesGuard } from '../../common/guards/capabilities.guard';
import { Capabilities } from '../../common/decorators/capabilities.decorator';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('media')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, CapabilitiesGuard)
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post('presigned')
  @ApiOperation({ summary: 'Create a media asset record and get a presigned PUT upload URL' })
  @Capabilities(Capability.UPLOAD_MEDIA)
  createPresignedUpload(@Body() dto: CreateMediaAssetDto): Promise<PresignedUpload> {
    return this.media.createPresignedUpload(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List unlinked (orphan) media assets pending attachment' })
  @Capabilities(Capability.VIEW_COP_MAP)
  findOrphans(): Promise<MediaAsset[]> {
    return this.media.findOrphans();
  }

  @Put('content/:id')
  @Public()
  @HttpCode(204)
  @ApiOperation({ summary: 'Upload media bytes through a signed local-development URL' })
  uploadLocal(
    @Param('id') id: string,
    @Query('expires') expires: string,
    @Query('signature') signature: string,
    @Req() request: Request,
  ): Promise<void> {
    return this.media.uploadLocal(id, Number(expires), signature, request);
  }

  @Get('content/:id')
  @Public()
  @ApiOperation({ summary: 'Download media bytes through a signed local-development URL' })
  async openLocal(
    @Param('id') id: string,
    @Query('expires') expires: string,
    @Query('signature') signature: string,
  ): Promise<StreamableFile> {
    const content = await this.media.openLocal(id, Number(expires), signature);
    return new StreamableFile(content.stream, {
      type: content.mimeType,
      length: content.size,
      disposition: `inline; filename="${content.filename}"`,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get media asset metadata and a fresh download URL' })
  @Capabilities(Capability.VIEW_COP_MAP)
  findOne(@Param('id') id: string): Promise<MediaAsset> {
    return this.media.findOne(id);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Get a presigned download URL for a media asset' })
  @Capabilities(Capability.VIEW_COP_MAP)
  getDownloadUrl(@Param('id') id: string): Promise<{ url: string; expiresAt: string }> {
    return this.media.getDownloadUrl(id);
  }
}
