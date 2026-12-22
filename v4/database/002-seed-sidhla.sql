-- TEST/STAGING profile only; official names are intentionally replaced with samples. Do not run on existing production data.
-- Run after 001. This inserts only the registry profile, never an Auth account.
begin;
insert into public.sp_unions(name,division,district,upazila,administrator_name,administrator_title,administrator_other_title,secretary_name,ward_count,villages,post_offices,status)
values (
  '১০নং সিধলা ইউনিয়ন পরিষদ',
  'ময়মনসিংহ',
  'ময়মনসিংহ',
  'গৌরীপুর',
  'নমুনা প্রশাসক',
  'প্রশাসক, ১০নং সিধলা ইউনিয়ন পরিষদ',
  'পরীক্ষামূলক পরিচিতি',
  'নমুনা সচিব',
  9,
  ARRAY['সিধলা চারআনী', 'সিধলা আতকাপাড়া', 'সিধলা চানপুর', 'সিধলা কোনাডহর', 'সিধলা বারআনী', 'সিধলা মানিয়ারকান্দা', 'পশ্চিম পুনারিয়া', 'পূর্ব পুনারিয়া', 'গোবরা', 'ধীতপুর', 'কাকুরিয়াকান্দা', 'বরিচাপুর', 'চিতরাটিয়া', 'হাসনপুর', 'কুতুবপুর', 'উকুয়াকান্দা', 'বেড়া', 'টেংগুরীপাড়া', 'বালিয়াপাড়া', 'তাত্রাকান্দা', 'বলারকান্দা', 'নোয়াপাড়া', 'বালিজুড়ী', 'মনাটি', 'বেলতলী', 'পাইস্কা', 'চরপাড়া']::text[],
  ARRAY['সিধলা-২৪১১', 'নব বালিজুড়ী-২৪১১', 'ধীতপুর-২৪১১', 'সানুড়া-২২০০', 'কুটুরাগাঁও-২৪১১']::text[],
  'active'
) on conflict (name,district,upazila) do nothing;
commit;
