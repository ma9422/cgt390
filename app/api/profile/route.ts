import { z } from 'zod';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const optionalBirthday = z.union([
  z.literal(''),
  z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
    if (!value) return true;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, 'Birthday must be a valid date'),
]);

const detailsSchema = z.object({
  section: z.literal('details'),
  firstName: z.string().trim().min(1).max(50),
  lastName: z.string().trim().min(1).max(50),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(25),
  birthday: optionalBirthday,
}).strict();

const addressSchema = z.object({
  section: z.literal('addresses'),
  address1: z.string().trim().max(100),
  address2: z.string().trim().max(100),
  city: z.string().trim().max(100),
  state: z.string().trim().max(100),
  postalCode: z.string().trim().max(12),
}).strict();

const preferencesSchema = z.object({
  section: z.literal('preferences'),
  emailUpdates: z.boolean(),
  smsUpdates: z.boolean(),
}).strict();

const updateSchema = z.discriminatedUnion('section', [
  detailsSchema,
  addressSchema,
  preferencesSchema,
]);

export async function GET() {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('first_name,last_name,phone,birthday,address1,address2,city,state,postal_code,email_updates,sms_updates')
    .eq('id', authData.user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: 'Could not load profile' }, { status: 500 });
  }

  const profile = {
    firstName: typeof data?.first_name === 'string' ? data.first_name : '',
    lastName: typeof data?.last_name === 'string' ? data.last_name : '',
    email: typeof authData.user.email === 'string' ? authData.user.email : '',
    phone: typeof data?.phone === 'string' ? data.phone : '',
    birthday: typeof data?.birthday === 'string' ? data.birthday : '',
    address1: typeof data?.address1 === 'string' ? data.address1 : '',
    address2: typeof data?.address2 === 'string' ? data.address2 : '',
    city: typeof data?.city === 'string' ? data.city : '',
    state: typeof data?.state === 'string' ? data.state : '',
    postalCode: typeof data?.postal_code === 'string' ? data.postal_code : '',
    emailUpdates: typeof data?.email_updates === 'boolean' ? data.email_updates : true,
    smsUpdates: typeof data?.sms_updates === 'boolean' ? data.sms_updates : false,
  };

  return NextResponse.json({ profile });
}

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid profile data', issues: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const values = parsed.data;

  if (values.section === 'details') {
    if (authData.user.email !== values.email) {
      const { error: emailError } = await supabase.auth.updateUser({ email: values.email });
      if (emailError) {
        return NextResponse.json({ error: 'Email could not be updated' }, { status: 400 });
      }
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        first_name: values.firstName,
        last_name: values.lastName,
        phone: values.phone,
        birthday: values.birthday || null,
      })
      .eq('id', authData.user.id);

    if (error) {
      return NextResponse.json({ error: 'Profile details could not be saved' }, { status: 400 });
    }
  }

  if (values.section === 'addresses') {
    const { error } = await supabase
      .from('profiles')
      .update({
        address1: values.address1,
        address2: values.address2,
        city: values.city,
        state: values.state,
        postal_code: values.postalCode,
      })
      .eq('id', authData.user.id);

    if (error) {
      return NextResponse.json({ error: 'Address could not be saved' }, { status: 400 });
  }
  }

  if (values.section === 'preferences') {
    const { error } = await supabase
      .from('profiles')
      .update({
        email_updates: values.emailUpdates,
        sms_updates: values.smsUpdates,
      })
      .eq('id', authData.user.id);

    if (error) {
      return NextResponse.json({ error: 'Preferences could not be saved' }, { status: 400 });
    }
  }

  return NextResponse.json({ ok: true });
}
