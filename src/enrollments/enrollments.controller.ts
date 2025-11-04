import { Body, Controller, Get, Post } from '@nestjs/common';
import { EnrollmentsService } from './enrollments.service';
import { EnrollDto } from './dto/enroll.dto';
import { CompleteDto } from './dto/complete.dto';
import { UnenrollDto } from './dto/unenroll.dto';

@Controller()
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post('enroll')
  enroll(@Body() dto: EnrollDto) {
    return this.enrollmentsService.enroll(dto.studentId, dto.courseId);
  }

  @Post('complete')
  complete(@Body() dto: CompleteDto) {
    return this.enrollmentsService.complete(dto.enrollmentId);
  }

  @Post('unenroll')
  unenroll(@Body() dto: UnenrollDto) {
    return this.enrollmentsService.unenroll(dto.enrollmentId);
  }

  @Get('enrollments/active')
  active() {
    return this.enrollmentsService.active();
  }
}


