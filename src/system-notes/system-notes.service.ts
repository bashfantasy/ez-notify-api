import { Injectable } from '@nestjs/common';
import sanitizeHtml from 'sanitize-html';
import { PrismaService } from '../prisma/prisma.service.js';

const MAIN_NOTE_SLUG = 'main-log';

@Injectable()
export class SystemNotesService {
  constructor(private readonly prisma: PrismaService) {}

  async getMainNote() {
    const note = await this.prisma.systemNote.upsert({
      where: { slug: MAIN_NOTE_SLUG },
      create: {
        slug: MAIN_NOTE_SLUG,
        contentHtml: '<h3>數位蜂鳥 EZ-Notify v2</h3><p>系統日誌已遷移至 LifeOps PostgreSQL 18。</p>',
      },
      update: {},
    });
    return {
      slug: note.slug,
      contentHtml: note.contentHtml,
      updatedAt: note.updatedAt.toISOString(),
    };
  }

  async updateMainNote(contentHtml: string) {
    const clean = sanitizeHtml(contentHtml ?? '', {
      allowedTags: sanitizeHtml.defaults.allowedTags.concat([
        'h1',
        'h2',
        'h3',
        'h4',
        'span',
        'del',
        'u',
        'hr',
      ]),
      allowedAttributes: {
        ...sanitizeHtml.defaults.allowedAttributes,
        '*': ['style'],
        a: ['href', 'name', 'target', 'rel'],
      },
    });

    const note = await this.prisma.systemNote.upsert({
      where: { slug: MAIN_NOTE_SLUG },
      create: {
        slug: MAIN_NOTE_SLUG,
        contentHtml: clean,
      },
      update: {
        contentHtml: clean,
      },
    });

    return {
      slug: note.slug,
      contentHtml: note.contentHtml,
      updatedAt: note.updatedAt.toISOString(),
    };
  }
}
