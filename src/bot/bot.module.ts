import { Module } from '@nestjs/common';
import { BotService } from './bot.service';
import { CoursesService } from '../courses/courses.service';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { StudentsService } from '../students/students.service';
import { PrismaService } from '../prisma/prisma.service';
import { InstructorsService } from '../instructors/instructors.service';

@Module({
  providers: [BotService, CoursesService, EnrollmentsService, StudentsService, InstructorsService, PrismaService]
})
export class BotModule {}


