import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { IncidentsService } from '../incidents/incidents.service';
import type { RequestUser } from '../../common/decorators/current-user.decorator';

@Injectable()
export class PlaybooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly incidents: IncidentsService,
  ) {}

  async findAll(incidentId?: string) {
    const executions = await this.prisma.playbookExecution.findMany({
      where: incidentId ? { incidentId } : undefined,
      include: { startedBy: { select: { name: true } }, sop: { select: { steps: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    return executions.map((execution) => this.serialize(execution));
  }

  async findOne(id: string) {
    const execution = await this.prisma.playbookExecution.findUnique({
      where: { id },
      include: { startedBy: { select: { name: true } }, sop: { select: { steps: true } } },
    });
    if (!execution) throw new NotFoundException('Playbook execution not found');
    return this.serialize(execution);
  }

  async start(incidentId: string, sopCode: string, user: RequestUser) {
    const [incident, sop] = await Promise.all([
      this.prisma.incident.findUnique({ where: { id: incidentId } }),
      this.prisma.sop.findUnique({ where: { code: sopCode.toUpperCase() } }),
    ]);
    if (!incident) throw new NotFoundException('Incident not found');
    if (!sop) throw new NotFoundException('SOP not found');
    if (['CLOSED', 'DISMISSED'].includes(incident.status)) {
      throw new BadRequestException('Cannot start a playbook for a closed incident');
    }
    if (!sop.triggers.includes(incident.category)) {
      throw new BadRequestException('SOP does not apply to this incident category');
    }
    const existing = await this.prisma.playbookExecution.findUnique({
      where: { incidentId_sopCode: { incidentId, sopCode: sop.code } },
    });
    if (existing) return this.findOne(existing.id);

    const execution = await this.prisma.playbookExecution.create({
      data: {
        incidentId,
        sopCode: sop.code,
        startedById: user.id,
        stepStates: sop.steps.map((_, index) => ({
          index,
          completedAt: null,
          completedBy: null,
          note: null,
        })),
      },
    });
    await this.incidents.addEvent(incidentId, { type: 'UPDATED', note: `${sop.code} playbook started.` } as any, user);
    return this.findOne(execution.id);
  }

  async completeStep(id: string, stepIndex: number, note: string | undefined, user: RequestUser) {
    const execution = await this.prisma.playbookExecution.findUnique({
      where: { id },
      include: { sop: { select: { steps: true } } },
    });
    if (!execution) throw new NotFoundException('Playbook execution not found');
    if (execution.status !== 'ACTIVE') throw new BadRequestException('Playbook execution is not active');
    if (!Number.isInteger(stepIndex) || stepIndex !== execution.currentStep) {
      throw new BadRequestException(`Complete step ${execution.currentStep + 1} before continuing`);
    }
    if (stepIndex >= execution.sop.steps.length) throw new BadRequestException('Invalid playbook step');

    const states = (execution.stepStates as any[]).map((step) =>
      step.index === stepIndex
        ? { ...step, completedAt: new Date().toISOString(), completedBy: user.name, note: note?.trim() || null }
        : step,
    );
    const isComplete = stepIndex === execution.sop.steps.length - 1;
    await this.prisma.playbookExecution.update({
      where: { id },
      data: {
        stepStates: states,
        currentStep: isComplete ? execution.currentStep : execution.currentStep + 1,
        status: isComplete ? 'COMPLETED' : 'ACTIVE',
        completedAt: isComplete ? new Date() : null,
      },
    });
    await this.incidents.addEvent(
      execution.incidentId,
      {
        type: 'UPDATED',
        note: `${execution.sopCode} step ${stepIndex + 1} completed${note?.trim() ? `: ${note.trim()}` : '.'}`,
      } as any,
      user,
    );
    return this.findOne(id);
  }

  async dispatch(incidentId: string, responderId: string, user: RequestUser) {
    return this.incidents.dispatch(incidentId, responderId, user);
  }

  private serialize(execution: any) {
    return {
      id: execution.id,
      incidentId: execution.incidentId,
      sopCode: execution.sopCode,
      status: execution.status,
      currentStep: execution.currentStep,
      stepStates: execution.stepStates,
      startedById: execution.startedById,
      startedByName: execution.startedBy?.name ?? 'Unknown',
      startedAt: execution.startedAt,
      completedAt: execution.completedAt,
    };
  }
}
