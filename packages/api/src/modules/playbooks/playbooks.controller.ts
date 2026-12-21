import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Capability } from '@cewers/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CapabilitiesGuard } from '../../common/guards/capabilities.guard';
import { Capabilities } from '../../common/decorators/capabilities.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../common/decorators/current-user.decorator';
import { PlaybooksService } from './playbooks.service';

@ApiTags('playbooks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, CapabilitiesGuard)
@Controller('playbooks')
export class PlaybooksController {
  constructor(private readonly playbooks: PlaybooksService) {}

  @Get()
  @Capabilities(Capability.VIEW_COP_MAP)
  findAll(@Query('incidentId') incidentId?: string) {
    return this.playbooks.findAll(incidentId);
  }

  @Get(':id')
  @Capabilities(Capability.VIEW_COP_MAP)
  findOne(@Param('id') id: string) {
    return this.playbooks.findOne(id);
  }

  @Post('start')
  @Capabilities(Capability.TRIAGE_INCIDENT)
  start(@Body() dto: { incidentId: string; sopCode: string }, @CurrentUser() user: RequestUser) {
    return this.playbooks.start(dto.incidentId, dto.sopCode, user);
  }

  @Post(':id/steps/:stepIndex/complete')
  @Capabilities(Capability.TRIAGE_INCIDENT)
  completeStep(
    @Param('id') id: string,
    @Param('stepIndex') stepIndex: string,
    @Body() dto: { note?: string },
    @CurrentUser() user: RequestUser,
  ) {
    return this.playbooks.completeStep(id, Number(stepIndex), dto.note, user);
  }

  @Post('dispatch')
  @Capabilities(Capability.DISPATCH_RESPONDER)
  dispatch(@Body() dto: { incidentId: string; responderId: string }, @CurrentUser() user: RequestUser) {
    return this.playbooks.dispatch(dto.incidentId, dto.responderId, user);
  }
}
