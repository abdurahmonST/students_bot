import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class EnrollmentsService {
  private readonly logger = new Logger(EnrollmentsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async enroll(studentId: number, courseId: number) {
    return this.prisma.$transaction(async (tx) => {
      const course = await tx.course.findUnique({ where: { id: courseId } });
      if (!course) throw new NotFoundException('Course not found');
      if (course.seatsAvailable <= 0) throw new ConflictException('No seats available');

      // ensure student exists
      const student = await tx.student.findUnique({ where: { id: studentId } });
      if (!student) throw new NotFoundException('Student not found');

      // create enrollment
      const enrollment = await tx.enrollment.create({
        data: {
          studentId,
          courseId,
          enrolledDate: new Date()
        }
      });

      // decrement seats
      await tx.course.update({
        where: { id: courseId },
        data: { seatsAvailable: { decrement: 1 } }
      });

      this.logger.log(`Enroll studentId=${studentId} courseId=${courseId} enrollmentId=${enrollment.id}`);
      return enrollment;
    });
  }

  async complete(enrollmentId: number) {
    const existing = await this.prisma.enrollment.findUnique({ where: { id: enrollmentId } });
    if (!existing) throw new NotFoundException('Enrollment not found');
    const updated = await this.prisma.enrollment.update({
      where: { id: enrollmentId },
      data: { completed: true, completionDate: new Date() }
    });
    this.logger.log(`Complete enrollmentId=${enrollmentId} studentId=${updated.studentId} courseId=${updated.courseId}`);
    return updated;
  }

  async unenroll(enrollmentId: number) {
    return this.prisma.$transaction(async (tx) => {
      const enrollment = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
      if (!enrollment) throw new NotFoundException('Enrollment not found');
      if (enrollment.cancelled) return enrollment;

      const updated = await tx.enrollment.update({ where: { id: enrollmentId }, data: { cancelled: true } });

      // increase seats
      await tx.course.update({ where: { id: updated.courseId }, data: { seatsAvailable: { increment: 1 } } });

      this.logger.warn(`Unenroll enrollmentId=${enrollmentId} studentId=${updated.studentId} courseId=${updated.courseId}`);
      return updated;
    });
  }

  active() {
    return this.prisma.enrollment.findMany({ where: { completed: false, cancelled: false }, include: { course: true, student: true } });
  }
}


