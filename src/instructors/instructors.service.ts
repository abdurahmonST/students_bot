import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInstructorDto } from './dto/create-instructor.dto';
import { CreateStudentDto } from '../students/dto/create-student.dto';

@Injectable()
export class InstructorsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateInstructorDto) {
    return this.prisma.instructor.create({ data: dto });
  }

  findAll() {
    return this.prisma.instructor.findMany({ orderBy: { name: 'asc' } });
  }

  async findCourses(id: number) {
    const instructor = await this.prisma.instructor.findUnique({ where: { id } });
    if (!instructor) throw new NotFoundException('Instructor not found');
    return this.prisma.course.findMany({ where: { instructorId: id } });
  }

  async remove(id: number) {
    const instructor = await this.prisma.instructor.findUnique({ where: { id } });
    if (!instructor) throw new NotFoundException('Instructor not found');
    return this.prisma.instructor.delete({ where: { id } });
  }

  async update(id: number, data: Partial<CreateInstructorDto>) {
    const instructor = await this.prisma.instructor.findUnique({ where: { id } });
    if (!instructor) throw new NotFoundException('Instructor not found');
    return this.prisma.instructor.update({ where: { id }, data });
  }
}


