import { z } from 'zod';

export const CONSENT = 'I agree that KONU may contact me by phone, SMS or email about this enquiry. KONU keeps these details only to handle it.';
export const enquirySchema = z.object({
  subjectKind: z.enum(['property', 'project', 'parcel']), subjectId: z.string().regex(/^[A-Za-z0-9:_ /-]{1,80}$/),
  kind: z.enum(['enquiry', 'visit', 'video']),
  name: z.string().trim().min(2, 'Enter your name').max(80),
  phone: z.string().trim().transform((s) => s.replace(/[\s()-]/g, '')).pipe(z.string().regex(/^(\+91|0)?[6-9]\d{9}$|^\+[1-9]\d{7,14}$/, 'Enter a 10-digit Indian mobile number, or a number with its country code')),
  email: z.union([z.literal(''), z.email('Enter a full email address')]).optional(),
  message: z.string().trim().max(800).optional(),
  slot: z.iso.datetime({ offset: true }).optional(),
  consent: z.literal(true, 'Tick the box so KONU may contact you'),
  website: z.string().max(200).optional(),      // hidden field; only bots fill it
  openedMs: z.number().optional(),
});
export type Enquiry = z.input<typeof enquirySchema>;
