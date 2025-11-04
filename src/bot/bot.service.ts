import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Bot, InlineKeyboard } from 'grammy';
import { CoursesService } from '../courses/courses.service';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { StudentsService } from '../students/students.service';
import { InstructorsService } from '../instructors/instructors.service';

interface ConversationState {
  type: 'newcourse' | 'editcourse' | 'newstudent' | 'editstudent' | 'newinstructor' | 'editinstructor' | 'enrollCourse';
  step: number;
  entityId?: number;
  data: Record<string, any>;
}

function formatDate(date: Date): string {
  try {
    return date.toISOString().split('T')[0];
  } catch {
    return String(date);
  }
}

@Injectable()
export class BotService implements OnModuleInit {
  private readonly logger = new Logger(BotService.name);
  private bot?: Bot;
  private conversations = new Map<number, ConversationState>();

  constructor(
    private readonly coursesService: CoursesService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly studentsService: StudentsService,
    private readonly instructorsService: InstructorsService
  ) {}

  async onModuleInit(): Promise<void> {
    const token = process.env.BOT_TOKEN;
    if (!token) {
      this.logger.warn('BOT_TOKEN not provided; Telegram bot disabled');
      return;
    }
    this.bot = new Bot(token);

    this.registerHandlers();

    await this.bot.api.setMyCommands([
      { command: 'start', description: 'Boshlash' },
      { command: 'menu', description: 'Asosiy menyu' },
      { command: 'courses', description: "Kurslar ro'yxati" },
      { command: 'newcourse', description: "Kurs qo'shish (suhbat orqali)" },
      { command: 'newstudent', description: "Talaba qo'shish (suhbat)" },
      { command: 'newinstructor', description: "O'qituvchi qo'shish (suhbat)" },
      { command: 'editcourse', description: 'Kursni tahrirlash: /editcourse <id>' },
      { command: 'editstudent', description: 'Talabani tahrirlash: /editstudent <id>' },
      { command: 'editinstructor', description: 'O‘qituvchini tahrirlash: /editinstructor <id>' }
    ]);

    this.bot.start({ onStart: () => this.logger.log('Telegram bot started') });
  }

  private mainMenuKeyboard(): InlineKeyboard {
    return new InlineKeyboard()
      .text('📚 Kurslar', 'nav:courses')
      .text('👩‍🏫 O‘qituvchilar', 'nav:instructors')
      .row()
      .text('👩‍🎓 Talabalar', 'nav:students')
      .text('🧾 Enrollments', 'nav:enrollments');
  }

  private registerHandlers(): void {
    if (!this.bot) return;

    this.bot.command('start', async (ctx) => {
      const name = ctx.from?.first_name ? `${ctx.from.first_name} ${ctx.from?.last_name ?? ''}`.trim() : 'foydalanuvchi';
      const welcome = [
        `Assalomu alaykum, ${name}! 👋`,
        '',
        'Bu bot orqali kurslarni ko‘rish, yozilish va boshqarish mumkin.',
        '',
        'Asosiy buyruqlar:',
        '• /menu — asosiy menyu',
        '• /courses — kurslar ro‘yxati',
      ].join('\n');
      await ctx.reply(welcome, { reply_markup: this.mainMenuKeyboard() });
    });

    this.bot.command('menu', async (ctx) => {
      await ctx.reply('Menyu', { reply_markup: this.mainMenuKeyboard() });
    });

    // Courses list via command
    this.bot.command('courses', async (ctx) => {
      const courses = await this.coursesService.findAll();
      if (courses.length === 0) return ctx.reply("Hozircha kurslar yo'q");
      const kb = new InlineKeyboard();
      for (const c of courses.slice(0, 10)) {
        kb.text(`#${c.id} ${c.title}`, `course:info:${c.id}`).row();
      }
      kb.text("➕ Kurs qo'shish", 'course:add:hint');
      await ctx.reply("Kurslar (birini tanlang):", { reply_markup: kb });
    });

    // Enroll quick command remains
    this.bot.command('enroll', async (ctx) => {
      const text = ctx.message?.text ?? '';
      const [, courseIdStr, email] = text.split(/\s+/);
      const courseId = Number(courseIdStr);
      if (!courseId || !email) {
        return ctx.reply('Foydalanish: /enroll <courseId> <email>');
      }
      try {
        // find or create student by email, name from tg if available
        let student = await this.studentsService['prisma'].student.findUnique({ where: { email } });
        if (!student) {
          const name = ctx.from?.first_name ? `${ctx.from.first_name} ${ctx.from?.last_name ?? ''}`.trim() : 'Telegram User';
          student = await this.studentsService['prisma'].student.create({ data: { name, email, enrolledAt: new Date() } });
        }
        const enrollment = await this.enrollmentsService.enroll(student.id, courseId);
        await ctx.reply(`Muvaffaqiyatli yozildingiz! enrollmentId=${enrollment.id}`);
      } catch (e: any) {
        await ctx.reply(`Xatolik: ${e.message ?? 'yuborishda muammo'}`);
      }
    });

    // Add course via command remains
    this.bot.command('addcourse', async (ctx) => {
      const text = ctx.message?.text ?? '';
      const payload = text.replace(/^\/addcourse\s*/i, '');
      const parts = payload.split('|').map((s) => s.trim()).filter(Boolean);
      if (parts.length < 5) {
        return ctx.reply(
          "Foydalanish: /addcourse <title>|<description>|<startDate>|<endDate>|<capacity>[|<instructorId>]\nMisol: /addcourse Node.js Basics|Fundamentals|2025-12-01|2026-01-01|30"
        );
      }
      try {
        const [title, description, startDate, endDate, capacityStr, instructorIdStr] = parts;
        const capacity = Number(capacityStr);
        const instructorId = instructorIdStr ? Number(instructorIdStr) : undefined;
        if (!Number.isFinite(capacity) || capacity <= 0) {
          return ctx.reply("capacity musbat butun son bo'lishi kerak");
        }
        // Default price 0 if not in this command
        const course = await this.coursesService.create({
          title,
          description,
          startDate,
          endDate,
          capacity,
          instructorId,
          price: 0
        } as any);
        await ctx.reply(`Kurs yaratildi: #${course.id} — ${course.title}`);
      } catch (e: any) {
        await ctx.reply(`Kurs yaratishda xatolik: ${e.message ?? 'xatolik'}`);
      }
    });

    // Conversational create/edit flows
    this.bot.command('newcourse', async (ctx) => {
      const uid = ctx.from!.id;
      this.conversations.set(uid, { type: 'newcourse', step: 0, data: {} });
      await ctx.reply("Kurs nomi?");
    });

    this.bot.command('editcourse', async (ctx) => {
      const text = ctx.message?.text ?? '';
      const [, idStr] = text.split(/\s+/);
      const id = Number(idStr);
      if (!id) return ctx.reply('Foydalanish: /editcourse <id>');
      const uid = ctx.from!.id;
      this.conversations.set(uid, { type: 'editcourse', step: 0, entityId: id, data: {} });
      await ctx.reply("Yangi kurs nomi? (eski qiymatni qoldirmoqchi bo'lsangiz shu nomni qayta yuboring)");
    });

    this.bot.command('newstudent', async (ctx) => {
      const uid = ctx.from!.id;
      this.conversations.set(uid, { type: 'newstudent', step: 0, data: {} });
      await ctx.reply("Talaba ismi?");
    });

    this.bot.command('editstudent', async (ctx) => {
      const text = ctx.message?.text ?? '';
      const [, idStr] = text.split(/\s+/);
      const id = Number(idStr);
      if (!id) return ctx.reply('Foydalanish: /editstudent <id>');
      const uid = ctx.from!.id;
      this.conversations.set(uid, { type: 'editstudent', step: 0, entityId: id, data: {} });
      await ctx.reply('Yangi ism?');
    });

    this.bot.command('newinstructor', async (ctx) => {
      const uid = ctx.from!.id;
      this.conversations.set(uid, { type: 'newinstructor', step: 0, data: {} });
      await ctx.reply("O'qituvchi ismi?");
    });

    this.bot.command('editinstructor', async (ctx) => {
      const text = ctx.message?.text ?? '';
      const [, idStr] = text.split(/\s+/);
      const id = Number(idStr);
      if (!id) return ctx.reply('Foydalanish: /editinstructor <id>');
      const uid = ctx.from!.id;
      this.conversations.set(uid, { type: 'editinstructor', step: 0, entityId: id, data: {} });
      await ctx.reply('Yangi ism?');
    });

    // Handle conversation steps
    this.bot.on('message:text', async (ctx, next) => {
      const uid = ctx.from?.id;
      if (!uid) return next();
      const state = this.conversations.get(uid);
      if (!state) return next();
      const text = ctx.message!.text!.trim();

      try {
        if (state.type === 'newcourse') {
          if (state.step === 0) { state.data.title = text; state.step++; await ctx.reply('Kurs tavsifi?'); return; }
          if (state.step === 1) { state.data.description = text; state.step++; await ctx.reply('Boshlanish sanasi? (YYYY-MM-DD)'); return; }
          if (state.step === 2) { state.data.startDate = text; state.step++; await ctx.reply('Tugash sanasi? (YYYY-MM-DD)'); return; }
          if (state.step === 3) { state.data.endDate = text; state.step++; await ctx.reply('Capacity (butun, >0)?'); return; }
          if (state.step === 4) { const cap = Number(text); if (!Number.isFinite(cap) || cap <= 0) { await ctx.reply('Noto‘g‘ri capacity, qayta kiriting'); return; } state.data.capacity = cap; state.step++; await ctx.reply('Narx (butun)?'); return; }
          if (state.step === 5) { const price = Number(text); if (!Number.isFinite(price) || price < 0) { await ctx.reply('Noto‘g‘ri narx, qayta kiriting'); return; } state.data.price = price; state.step++; await ctx.reply('Instructor ID (ixtiyoriy, bo‘sh qoldirish uchun 0)'); return; }
          if (state.step === 6) { const instr = Number(text); state.data.instructorId = instr > 0 ? instr : undefined; const created = await this.coursesService.create(state.data as any); await ctx.reply(`Kurs yaratildi: #${created.id} — ${created.title}`); this.conversations.delete(uid); return; }
        }

        if (state.type === 'editcourse') {
          if (state.step === 0) { state.data.title = text; state.step++; await ctx.reply('Yangi tavsif?'); return; }
          if (state.step === 1) { state.data.description = text; state.step++; await ctx.reply('Yangi start (YYYY-MM-DD)?'); return; }
          if (state.step === 2) { state.data.startDate = text; state.step++; await ctx.reply('Yangi end (YYYY-MM-DD)?'); return; }
          if (state.step === 3) { const n = Number(text); if (!Number.isFinite(n) || n <= 0) { await ctx.reply('Capacity noto‘g‘ri'); return; } state.data.capacity = n; state.step++; await ctx.reply('Yangi narx (butun)?'); return; }
          if (state.step === 4) { const p = Number(text); if (!Number.isFinite(p) || p < 0) { await ctx.reply('Narx noto‘g‘ri'); return; } state.data.price = p; state.step++; await ctx.reply('Instructor ID (ixtiyoriy, 0 bo‘lsa o‘zgarmaydi)'); return; }
          if (state.step === 5) { const instr = Number(text); if (instr > 0) state.data.instructorId = instr; const updated = await this.coursesService.update(state.entityId!, state.data as any); await ctx.reply(`Kurs yangilandi: #${updated.id} — ${updated.title}`); this.conversations.delete(uid); return; }
        }

        if (state.type === 'newstudent') {
          if (state.step === 0) { state.data.name = text; state.step++; await ctx.reply('Email?'); return; }
          if (state.step === 1) { state.data.email = text; const st = await this.studentsService.create({ name: state.data.name, email: state.data.email }); await ctx.reply(`Talaba qo‘shildi: #${st.id} — ${st.name}`); this.conversations.delete(uid); return; }
        }

        if (state.type === 'editstudent') {
          if (state.step === 0) { state.data.name = text; state.step++; await ctx.reply('Yangi email?'); return; }
          if (state.step === 1) { state.data.email = text; const st = await this.studentsService.update(state.entityId!, { name: state.data.name, email: state.data.email }); await ctx.reply(`Talaba yangilandi: #${st.id} — ${st.name}`); this.conversations.delete(uid); return; }
        }

        if (state.type === 'newinstructor') {
          if (state.step === 0) { state.data.name = text; state.step++; await ctx.reply('Email?'); return; }
          if (state.step === 1) { state.data.email = text; state.step++; await ctx.reply('Bio (ixtiyoriy, bo‘sh qoldirish uchun - yozing: -)'); return; }
          if (state.step === 2) { state.data.bio = text === '-' ? undefined : text; const ins = await this.instructorsService.create({ name: state.data.name, email: state.data.email, bio: state.data.bio }); await ctx.reply(`O‘qituvchi qo‘shildi: #${ins.id} — ${ins.name}`); this.conversations.delete(uid); return; }
        }

        if (state.type === 'editinstructor') {
          if (state.step === 0) { state.data.name = text; state.step++; await ctx.reply('Yangi email?'); return; }
          if (state.step === 1) { state.data.email = text; state.step++; await ctx.reply('Yangi bio? (ixtiyoriy, - bo‘lsa o‘zgarmaydi)'); return; }
          if (state.step === 2) { if (text !== '-') state.data.bio = text; const ins = await this.instructorsService.update(state.entityId!, state.data); await ctx.reply(`O‘qituvchi yangilandi: #${ins.id} — ${ins.name}`); this.conversations.delete(uid); return; }
        }

        if (state.type === 'enrollCourse') {
          let studentId: number | undefined;
          let email: string | undefined;
          if (text.startsWith('#')) {
            const n = Number(text.slice(1));
            if (Number.isFinite(n)) studentId = n;
          } else if (text.includes('@')) {
            email = text.toLowerCase();
          }
          if (!studentId && !email) {
            await ctx.reply('Noto‘g‘ri format. Masalan: user@example.com yoki #123');
            return;
          }
          if (!studentId && email) {
            let student = await this.studentsService['prisma'].student.findUnique({ where: { email } });
            if (!student) {
              const genName = ctx.from?.first_name ? `${ctx.from.first_name} ${ctx.from?.last_name ?? ''}`.trim() : email.split('@')[0];
              student = await this.studentsService['prisma'].student.create({ data: { name: genName, email, enrolledAt: new Date() } });
            }
            studentId = student.id;
          }
          const enrollment = await this.enrollmentsService.enroll(studentId!, state.entityId!);
          await ctx.reply(`Talaba yozildi: enrollmentId=${enrollment.id}`);
          this.conversations.delete(uid);
          return;
        }
      } catch (e: any) {
        await ctx.reply(`Xatolik: ${e.message ?? 'suhbatda xatolik'}`);
        this.conversations.delete(uid);
      }

      return next();
    });

    // Navigation callbacks - Courses
    this.bot.callbackQuery('nav:courses', async (ctx) => {
      const courses = await this.coursesService.findAll();
      if (courses.length === 0) return ctx.answerCallbackQuery({ text: "Kurslar yo'q" });
      const kb = new InlineKeyboard();
      for (const c of courses.slice(0, 10)) {
        kb.text(`#${c.id} ${c.title}`, `course:info:${c.id}`).row();
      }
      kb.text("➕ Kurs qo'shish", 'course:add:hint').row().text('⬅️ Orqaga', 'menu:back');
      await ctx.editMessageText('Kurslar (birini tanlang):', { reply_markup: kb }).catch(async () => {
        await ctx.reply('Kurslar (birini tanlang):', { reply_markup: kb });
      });
      await ctx.answerCallbackQuery();
    });

    this.bot.callbackQuery(/^course:info:(\d+)$/, async (ctx) => {
      const id = Number(ctx.match![1]);
      const course = await this.coursesService.findOne(id);
      const instructorName = (course as any).instructor?.name ?? '-';
      const text = `#${course.id} — ${course.title}\n\n${course.description}\n\nBoshlanish: ${formatDate(course.startDate)}\nTugash: ${formatDate(course.endDate)}\nJoy: ${course.seatsAvailable}/${course.capacity}\nNarx: ${course.price}\nO‘qituvchi: ${instructorName}`;
      const kb = new InlineKeyboard()
        .text('✏️ Edit', `course:edit:${id}`)
        .text('🗑 O‘chirish', `course:del:${id}`)
        .row()
        .text("➕ O‘quvchi qo‘shish", `course:addstudent:${id}`)
        .row()
        .text('👥 Roster', `course:roster:${id}`)
        .row()
        .text('⬅️ Orqaga', 'nav:courses');
      await ctx.editMessageText(text, { reply_markup: kb }).catch(async () => {
        await ctx.reply(text, { reply_markup: kb });
      });
      await ctx.answerCallbackQuery();
    });

    this.bot.callbackQuery(/^course:edit:(\d+)$/, async (ctx) => {
      const id = Number(ctx.match![1]);
      const uid = ctx.from!.id;
      this.conversations.set(uid, { type: 'editcourse', step: 0, entityId: id, data: {} });
      await ctx.answerCallbackQuery();
      await ctx.reply("Yangi kurs nomi?");
    });

    this.bot.callbackQuery(/^course:roster:(\d+)$/, async (ctx) => {
      const id = Number(ctx.match![1]);
      const roster = await this.coursesService.roster(id);
      const lines = roster.students.length
        ? roster.students.map((e) => `• #${e.student.id} ${e.student.name} (${e.student.email})`).join('\n')
        : 'Hali talaba yozilmagan';
      await ctx.editMessageText(`Kurs: ${roster.course.title}\n\nRoster:\n${lines}`, {
        reply_markup: new InlineKeyboard().text('⬅️ Orqaga', `course:info:${id}`)
      }).catch(async () => {
        await ctx.reply(`Kurs: ${roster.course.title}\n\nRoster:\n${lines}`, {
          reply_markup: new InlineKeyboard().text('⬅️ Orqaga', `course:info:${id}`)
        });
      });
      await ctx.answerCallbackQuery();
    });

    // Add student to course - start
    this.bot.callbackQuery(/^course:addstudent:(\d+)$/, async (ctx) => {
      const courseId = Number(ctx.match![1]);
      const uid = ctx.from!.id;
      this.conversations.set(uid, { type: 'enrollCourse', step: 0, entityId: courseId, data: {} });
      await ctx.answerCallbackQuery();
      await ctx.reply(`Talaba email yoki ID ni yuboring (masalan: user@example.com yoki #123)\nKurs: #${courseId}`);
    });

    this.bot.callbackQuery(/^course:del:(\d+)$/, async (ctx) => {
      const id = Number(ctx.match![1]);
      try {
        await this.coursesService.remove(id);
        await ctx.answerCallbackQuery({ text: 'Kurs o‘chirildi' });
        const courses = await this.coursesService.findAll();
        const kb = new InlineKeyboard();
        for (const c of courses.slice(0, 10)) kb.text(`#${c.id} ${c.title}`, `course:info:${c.id}`).row();
        kb.text("➕ Kurs qo'shish", 'course:add:hint');
        await ctx.editMessageText('Kurslar (birini tanlang):', { reply_markup: kb }).catch(async () => { await ctx.reply('Kurslar (birini tanlang):', { reply_markup: kb }); });
      } catch (e: any) {
        await ctx.answerCallbackQuery({ text: e.message ?? 'O‘chirib bo‘lmadi', show_alert: true });
      }
    });

    this.bot.callbackQuery('course:add:hint', async (ctx) => {
      await ctx.answerCallbackQuery();
      await ctx.reply("Kurs qo'shish uchun: /newcourse (suhbat) yoki /addcourse <title>|<description>|<startDate>|<endDate>|<capacity>[|<instructorId>]");
    });

    // Students list / info / delete / edit
    this.bot.callbackQuery('nav:students', async (ctx) => {
      const students = await this.studentsService.findAll();
      if (students.length === 0) {
        await ctx.answerCallbackQuery();
        return ctx.editMessageText("Talabalar yo'q", { reply_markup: this.mainMenuKeyboard() }).catch(async () => {
          await ctx.reply("Talabalar yo'q", { reply_markup: this.mainMenuKeyboard() });
        });
      }
      const kb = new InlineKeyboard();
      for (const s of students.slice(0, 10)) {
        kb.text(`#${s.id} ${s.name}`, `student:info:${s.id}`).row();
      }
      kb.text("➕ Qo‘shish", 'student:add:hint').row().text('⬅️ Orqaga', 'menu:back');
      await ctx.editMessageText("Talabalar (birini tanlang):", { reply_markup: kb }).catch(async () => {
        await ctx.reply("Talabalar (birini tanlang):", { reply_markup: kb });
      });
      await ctx.answerCallbackQuery();
    });

    this.bot.callbackQuery('student:add:hint', async (ctx) => { await ctx.answerCallbackQuery(); await ctx.reply("Talaba qo‘shish: /newstudent"); });

    this.bot.callbackQuery(/^student:info:(\d+)$/, async (ctx) => {
      const id = Number(ctx.match![1]);
      const data = await this.studentsService.findOneWithEnrollments(id);
      const lines = data.enrollments.length
        ? data.enrollments.map((e) => `• ${e.course.title} (${e.completed ? 'yakunlangan' : 'aktiv'})`).join('\n')
        : 'Hali kurslarga yozilmagan';
      const text = `#${data.student.id} — ${data.student.name} — ${data.student.email}\n\nEnrollments:\n${lines}`;
      const kb = new InlineKeyboard()
        .text('🗑 O‘chirish', `student:del:${id}`)
        .text('✏️ Edit', `student:edit:${id}`)
        .row()
        .text('⬅️ Orqaga', 'nav:students');
      await ctx.editMessageText(text, { reply_markup: kb }).catch(async () => {
        await ctx.reply(text, { reply_markup: kb });
      });
      await ctx.answerCallbackQuery();
    });

    this.bot.callbackQuery(/^student:del:(\d+)$/, async (ctx) => {
      const id = Number(ctx.match![1]);
      try {
        await this.studentsService.remove(id);
        await ctx.answerCallbackQuery({ text: 'Talaba o‘chirildi' });
        const students = await this.studentsService.findAll();
        if (students.length === 0) { return ctx.editMessageText("Talabalar yo'q", { reply_markup: this.mainMenuKeyboard() }).catch(async () => { await ctx.reply("Talabalar yo'q", { reply_markup: this.mainMenuKeyboard() }); }); }
        const kb = new InlineKeyboard();
        for (const s of students.slice(0, 10)) kb.text(`#${s.id} ${s.name}`, `student:info:${s.id}`).row();
        await ctx.editMessageText('Talabalar (birini tanlang):', { reply_markup: kb }).catch(async () => { await ctx.reply('Talabalar (birini tanlang):', { reply_markup: kb }); });
      } catch (e: any) {
        await ctx.answerCallbackQuery({ text: e.message ?? 'O‘chirib bo‘lmadi', show_alert: true });
      }
    });

    this.bot.callbackQuery(/^student:edit:(\d+)$/, async (ctx) => { const id = Number(ctx.match![1]); const uid = ctx.from!.id; this.conversations.set(uid, { type: 'editstudent', step: 0, entityId: id, data: {} }); await ctx.answerCallbackQuery(); await ctx.reply('Yangi ism?'); });

    // Instructors list / info / delete / edit
    this.bot.callbackQuery('nav:instructors', async (ctx) => {
      const list = await this.instructorsService.findAll();
      if (list.length === 0) {
        await ctx.answerCallbackQuery();
        return ctx.editMessageText("O‘qituvchilar yo‘q", { reply_markup: this.mainMenuKeyboard() }).catch(async () => {
          await ctx.reply("O‘qituvchilar yo‘q", { reply_markup: this.mainMenuKeyboard() });
        });
      }
      const kb = new InlineKeyboard();
      for (const i of list.slice(0, 10)) {
        kb.text(`#${i.id} ${i.name}`, `instructor:info:${i.id}`).row();
      }
      kb.text("➕ Qo‘shish", 'instructor:add:hint').row().text('⬅️ Orqaga', 'menu:back');
      await ctx.editMessageText("O‘qituvchilar (birini tanlang):", { reply_markup: kb }).catch(async () => {
        await ctx.reply("O‘qituvchilar (birini tanlang):", { reply_markup: kb });
      });
      await ctx.answerCallbackQuery();
    });

    this.bot.callbackQuery(/^instructor:info:(\d+)$/, async (ctx) => {
      const id = Number(ctx.match![1]);
      const instList = await this.instructorsService.findAll();
      const inst = instList.find((x) => x.id === id);
      const courses = await this.instructorsService.findCourses(id);
      const text = `#${inst?.id} — ${inst?.name} — ${inst?.email}\nBio: ${inst?.bio ?? '-'}\nKurslar soni: ${courses.length}`;
      const kb = new InlineKeyboard()
        .text('🗑 O‘chirish', `instructor:del:${id}`)
        .text('✏️ Edit', `instructor:edit:${id}`)
        .row()
        .text('⬅️ Orqaga', 'nav:instructors');
      await ctx.editMessageText(text, { reply_markup: kb }).catch(async () => {
        await ctx.reply(text, { reply_markup: kb });
      });
      await ctx.answerCallbackQuery();
    });

    this.bot.callbackQuery(/^instructor:del:(\d+)$/, async (ctx) => {
      const id = Number(ctx.match![1]);
      try {
        await this.instructorsService.remove(id);
        await ctx.answerCallbackQuery({ text: 'O‘qituvchi o‘chirildi' });
        const list = await this.instructorsService.findAll();
        if (list.length === 0) { return ctx.editMessageText("O‘qituvchilar yo‘q", { reply_markup: this.mainMenuKeyboard() }).catch(async () => { await ctx.reply("O‘qituvchilar yo‘q", { reply_markup: this.mainMenuKeyboard() }); }); }
        const kb = new InlineKeyboard();
        for (const i of list.slice(0, 10)) kb.text(`#${i.id} ${i.name}`, `instructor:info:${i.id}`).row();
        await ctx.editMessageText('O‘qituvchilar (birini tanlang):', { reply_markup: kb }).catch(async () => { await ctx.reply('O‘qituvchilar (birini tanlang):', { reply_markup: kb }); });
      } catch (e: any) {
        await ctx.answerCallbackQuery({ text: e.message ?? 'O‘chirib bo‘lmadi', show_alert: true });
      }
    });

    this.bot.callbackQuery(/^instructor:edit:(\d+)$/, async (ctx) => { const id = Number(ctx.match![1]); const uid = ctx.from!.id; this.conversations.set(uid, { type: 'editinstructor', step: 0, entityId: id, data: {} }); await ctx.answerCallbackQuery(); await ctx.reply('Yangi ism?'); });

    // Enrollments overview
    this.bot.callbackQuery('nav:enrollments', async (ctx) => {
      const active = await this.enrollmentsService.active();
      const lines = active.length ? active.map((e) => `• ${e.student.name} → ${e.course.title}`).join('\n') : "Hozircha aktiv enrollmentlar yo'q";
      await ctx.editMessageText(lines, { reply_markup: this.mainMenuKeyboard() }).catch(async () => { await ctx.reply(lines, { reply_markup: this.mainMenuKeyboard() }); });
      await ctx.answerCallbackQuery();
    });

    this.bot.callbackQuery('menu:back', async (ctx) => { await ctx.editMessageText('Menyu', { reply_markup: this.mainMenuKeyboard() }).catch(async () => { await ctx.reply('Menyu', { reply_markup: this.mainMenuKeyboard() }); }); await ctx.answerCallbackQuery(); });
  }
}


