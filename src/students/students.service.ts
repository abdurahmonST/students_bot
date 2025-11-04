import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStudentDto } from './dto/create-student.dto';

@Injectable()
export class StudentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateStudentDto) {
    return this.prisma.student.create({
      data: {
        name: dto.name,
        email: dto.email,
        enrolledAt: new Date()
      }
    });
  }

  findAll() {
    return this.prisma.student.findMany({ orderBy: { name: 'asc' } });
  }

  async findOneWithEnrollments(id: number) {
    const student = await this.prisma.student.findUnique({ where: { id } });
    if (!student) throw new NotFoundException('Student not found');
    const enrollments = await this.prisma.enrollment.findMany({ where: { studentId: id }, include: { course: true } });
    return { student, enrollments };
  }

  async history(id: number) {
    const student = await this.prisma.student.findUnique({ where: { id } });
    if (!student) throw new NotFoundException('Student not found');
    const enrollments = await this.prisma.enrollment.findMany({ where: { studentId: id }, orderBy: { enrolledDate: 'desc' }, include: { course: true } });
    return { student, history: enrollments };
  }

  async remove(id: number) {
    const student = await this.prisma.student.findUnique({ where: { id } });
    if (!student) throw new NotFoundException('Student not found');
    return this.prisma.student.delete({ where: { id } });
  }

  async update(id: number, data: { name?: string; email?: string }) {
    const student = await this.prisma.student.findUnique({ where: { id } });
    if (!student) throw new NotFoundException('Student not found');
    return this.prisma.student.update({ where: { id }, data });
  }
}


