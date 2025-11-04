import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

type CourseStatus = 'upcoming' | 'ongoing' | 'ended';

@Injectable()
export class CoursesService {
  private readonly logger = new Logger(CoursesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCourseDto) {
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    const created = await this.prisma.course.create({
      data: {
        title: dto.title,
        description: dto.description,
        startDate,
        endDate,
        capacity: dto.capacity,
        seatsAvailable: dto.capacity,
        price: dto.price,
        instructorId: dto.instructorId ?? null
      }
    });
    this.logger.log(`Course created courseId=${created.id}`);
    return created;
  }

  async findAll(filter?: { status?: CourseStatus }) {
    const now = new Date();
    let where: any = {};
    if (filter?.status === 'upcoming') {
      where = { startDate: { gt: now } };
    } else if (filter?.status === 'ongoing') {
      where = { startDate: { lte: now }, endDate: { gte: now } };
    } else if (filter?.status === 'ended') {
      where = { endDate: { lt: now } };
    }
    return this.prisma.course.findMany({ where, orderBy: { startDate: 'asc' } });
  }

  async findOne(id: number) {
    const course = await this.prisma.course.findUnique({ where: { id }, include: { instructor: true } });
    if (!course) throw new NotFoundException('Course not found');
    return course;
  }

  async update(id: number, dto: UpdateCourseDto) {
    const existing = await this.prisma.course.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Course not found');

    let seatsAvailable = existing.seatsAvailable;
    let capacity = existing.capacity;
    if (typeof dto.capacity === 'number') {
      capacity = dto.capacity;
      const currentEnrolledCount = await this.prisma.enrollment.count({
        where: { courseId: id, cancelled: false }
      });
      seatsAvailable = Math.max(0, capacity - currentEnrolledCount);
    }

    const updated = await this.prisma.course.update({
      where: { id },
      data: {
        title: dto.title ?? existing.title,
        description: dto.description ?? existing.description,
        startDate: dto.startDate ? new Date(dto.startDate) : existing.startDate,
        endDate: dto.endDate ? new Date(dto.endDate) : existing.endDate,
        capacity,
        seatsAvailable,
        instructorId: dto.instructorId ?? existing.instructorId,
        price: typeof dto.price === 'number' ? dto.price : existing.price
      }
    });
    return updated;
  }

  async remove(id: number) {
    const existing = await this.prisma.course.findUnique({ where: { id }, include: { enrollments: true } });
    if (!existing) throw new NotFoundException('Course not found');

    if (existing.enrollments.length > 0) {
      // Implementatsiya siyosati: o'chirishni cheklaymiz
      throw new Error('Course has enrollments and cannot be deleted');
    }

    const deleted = await this.prisma.course.delete({ where: { id } });
    this.logger.warn(`Course deleted courseId=${id}`);
    return deleted;
  }

  async roster(id: number) {
    const course = await this.prisma.course.findUnique({ where: { id } });
    if (!course) throw new NotFoundException('Course not found');
    const students = await this.prisma.enrollment.findMany({
      where: { courseId: id, cancelled: false },
      include: { student: true },
      orderBy: { enrolledDate: 'asc' }
    });
    return { course, students };
  }
}


