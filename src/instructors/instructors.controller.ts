import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { InstructorsService } from './instructors.service';
import { CreateInstructorDto } from './dto/create-instructor.dto';

@Controller('instructors')
export class InstructorsController {
  constructor(private readonly instructorsService: InstructorsService) {}

  @Post()
  create(@Body() dto: CreateInstructorDto) {
    return this.instructorsService.create(dto);
  }

  @Get()
  findAll() {
    return this.instructorsService.findAll();
  }

  @Get(':id/courses')
  findCourses(@Param('id', ParseIntPipe) id: number) {
    return this.instructorsService.findCourses(id);
  }
}


