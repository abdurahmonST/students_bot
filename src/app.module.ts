import { Module } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';
import { CoursesModule } from './courses/courses.module';
import { InstructorsModule } from './instructors/instructors.module';
import { StudentsModule } from './students/students.module';
import { EnrollmentsModule } from './enrollments/enrollments.module';
import { BotModule } from './bot/bot.module';

@Module({
  imports: [CoursesModule, InstructorsModule, StudentsModule, EnrollmentsModule, BotModule],
  providers: [PrismaService]
})
export class AppModule {}


