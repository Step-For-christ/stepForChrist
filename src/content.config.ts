import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// To add an answer, copy any file in src/content/questions and change it.
export const collections = {
  questions: defineCollection({
    loader: glob({ pattern: '*.mdx', base: './src/content/questions' }),
    schema: z.object({
      title: z.string(),
      topic: z.string().trim().min(1),
      datePublished: z.iso.datetime(), // UTC release timestamp for the feed
      dateModified: z.iso.date(),
      objection: z.string(),
      short: z.string(), // answers the objection on the homepage
      opening: z.string().optional(), // answers the title, for pages where `short` would sound wrong after it
      description: z.string().max(165),
      order: z.number(),
      minutes: z.number(),
      video: z.string().optional(),
      sources: z.array(z.object({ title: z.string(), url: z.string().url(), note: z.string().optional() })),
      next: z.string()
    }).refine(data => data.dateModified >= data.datePublished.slice(0, 10), {
      message: 'An answer cannot be revised before its publication date.',
      path: ['dateModified']
    })
  })
};
