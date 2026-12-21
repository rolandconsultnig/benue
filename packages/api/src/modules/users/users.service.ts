import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma.service';
import type { AuthUser } from '@cewers/shared';
import type { Role } from '@cewers/shared';
import { normalizePhone, getPhoneVariants } from '../../common/utils/phone';

const PROFILE_SELECT = {
  id: true,
  phone: true,
  username: true,
  name: true,
  role: true,
  agency: true,
  lgaId: true,
  avatarUrl: true,
  mustChangePassword: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string): Promise<AuthUser> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: PROFILE_SELECT });
    if (!u) throw new NotFoundException('User not found');
    return { ...u, agency: u.agency ?? undefined, lgaId: u.lgaId ?? undefined, avatarUrl: u.avatarUrl ?? undefined };
  }

  async findAll(role?: Role) {
    return this.prisma.user.findMany({
      where: role ? { role } : undefined,
      select: {
        ...PROFILE_SELECT,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Create an operator with a one-time password that is returned only once. */
  async create(dto: {
    username: string;
    phone: string;
    name: string;
    role: Role;
    agency?: string;
    lgaId?: string;
  }): Promise<{ user: AuthUser; temporaryPassword: string }> {
    const username = dto.username.trim().toLowerCase();
    const rawPhone = dto.phone.trim();
    const normalizedPhone = normalizePhone(rawPhone);
    const variants = getPhoneVariants(rawPhone);

    const [existingPhone, existingUsername] = await Promise.all([
      this.prisma.user.findFirst({ where: { phone: { in: variants } } }),
      this.prisma.user.findUnique({ where: { username } }),
    ]);
    if (existingPhone) throw new ConflictException('Phone already registered');
    if (existingUsername) throw new ConflictException('Username already registered');

    const temporaryPassword = randomBytes(18).toString('base64url');
    const passwordHash = await bcrypt.hash(temporaryPassword, 12);
    const u = await this.prisma.user.create({
      data: {
        username,
        phone: normalizedPhone,
        name: dto.name.trim(),
        passwordHash,
        role: dto.role,
        agency: (dto.agency as any) || null,
        lgaId: dto.lgaId || null,
        isActive: true,
        mustChangePassword: true,
      },
      select: PROFILE_SELECT,
    });
    return {
      user: { ...u, agency: u.agency ?? undefined, lgaId: u.lgaId ?? undefined, avatarUrl: u.avatarUrl ?? undefined },
      temporaryPassword,
    };
  }

  async setActive(userId: string, isActive: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id: userId }, data: { isActive } });
      if (!isActive) {
        await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      return user;
    });
  }
}
