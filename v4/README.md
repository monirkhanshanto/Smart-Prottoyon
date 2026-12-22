# স্মার্ট প্রত্যয়ন — V4 নিরাপদ উন্নয়ন ভিত্তি

এই ডিরেক্টরিতে V4 ZIP থেকে স্থানান্তরিত ডিজাইন, ইউনিয়ন প্রোফাইল, QR লাইব্রেরি ও লাইসেন্স, Supabase SQL 001–008 এবং আলাদা কর্মকর্তা/Super Admin TEST ইন্টারফেস রয়েছে। মূল শাখার Public Preview-এর পরিবর্তে এটি এখনো প্রকাশ করা হয়নি।

## নাগরিক পোর্টাল
`index.html`-এ ২২টি সেবা, ইউনিয়ন নির্বাচন, নাগরিক আবেদন ও আবেদন ট্র্যাকিং UI আছে। Supabase migration 009 এবং public-applications Edge Function deploy না হওয়া পর্যন্ত ফরম নিজে থেকে নিষ্ক্রিয় থাকবে। কাগজপত্র আপলোড, সনদ ইস্যু/প্রিন্ট এবং QR যাচাই এখনো চালু হয়নি। পুরোনো localStorage-ভিত্তিক লগইন ও ডেমো সার্ভার প্রকাশ করা হয়নি।

## Supabase — TEST ONLY
`online-admin/`-এর কর্মকর্তা প্যানেল ও কেন্দ্রীয় প্যানেল V4 থেকে সংরক্ষিত। বর্তমান `config.js` খালি; দুই প্যানেলই localhost-only এবং লগইন ডিফল্টে বন্ধ। বিদ্যমান প্রকল্পে নতুন SQL চালাবেন না। নতুন বিচ্ছিন্ন পরীক্ষামূলক পরিবেশে SQL ক্রম ও অনুমতি যাচাই করে কর্তৃপক্ষের অনুমতি অনুযায়ী কনফিগার করতে হবে। পরীক্ষামূলক staff enrollment-এর UID খালি রাখা হয়েছে। সিধলা প্রোফাইলে কর্মকর্তার নাম নমুনা হিসেবে প্রতিস্থাপিত; সব তথ্য যাচাইসাপেক্ষ।

## সীমাবদ্ধতা
এটি production release নয়। Migration ও Edge Functions এখনো Supabase-এ deploy হয়নি; live JWT/RLS/MFA/access-control, email invitation, cross-union isolation, backup/restore এবং browser runtime test বাকি। নিরাপদ file storage, privacy/retention review ও সংশ্লিষ্ট ইউনিয়নের লিখিত অনুমোদন ছাড়া বাস্তব নাগরিকের তথ্য সংগ্রহ বা সরকারি সনদ ইস্যু করা যাবে না।


## নাগরিক আবেদন ও কর্মকর্তা অ্যাকাউন্ট — নতুন ভিত্তি

- database/009-live-applications-and-staff.sql হলো নতুন additive migration। এটি 001–008-এর TEST-ONLY টেবিল বদলায় না; sp_applications ও sp_application_audit নামে আলাদা লাইভ-আবেদন কাঠামো তৈরি করে।
- 009 একবারই চালাতে হবে, একই dedicated Supabase project-এ, 001–008 সফল হওয়ার পর। 001–008 পুনরায় চালাবেন না।
- 010-verify-live-applications.sql শুধু read-only structural check; এটি বাস্তব JWT/RLS test নয়।
- supabase/functions/public-applications/ নাগরিকের account ছাড়াই আবেদন জমা ও আবেদন নম্বর + মোবাইল দিয়ে সীমিত tracking দেয়। Public caller সরাসরি database table পড়তে বা লিখতে পারে না।
- supabase/functions/manage-staff/ MFA-যাচাইকৃত Super Admin-কে ইমেইল আমন্ত্রণের মাধ্যমে উদ্যোক্তা, সচিব ও প্রশাসক অ্যাকাউন্ট তৈরি/বন্ধ করার অনুমতি দেয়। পাসওয়ার্ড Super Admin তৈরি করেন না; কর্মকর্তা আমন্ত্রণ লিংকে নিজে সেট করেন।
- Edge Functions deploy করার আগে Supabase project-এ supabase/config.toml-এর verify_jwt=false সেটিংসহ function source deploy করতে হবে। manage-staff নিজেই JWT, Super Admin role, enabled state এবং aal2 যাচাই করে।
- STAFF_INVITE_REDIRECT_URL চাইলে Supabase Edge Function secret হিসেবে সেট করা যায়; ডিফল্ট redirect https://monirkhanshanto.github.io/Smart-Prottoyon/v4/online-admin/staff.html?invite=1। এই URL Supabase Auth > URL Configuration > Redirect URLs-এ অনুমোদিত থাকতে হবে।
- SP_TRACKING_PEPPER ঐচ্ছিক; না দিলে Edge Function service-role key-কে server-side HMAC key হিসেবে ব্যবহার করে। কোনো অবস্থাতেই service-role key browser config বা GitHub source-এ রাখা যাবে না।
- Browser config.js-এ শুধু Supabase URL এবং public publishable key আছে; এগুলো public client configuration, service-role credential নয়।
- আপাতত ফাইল আপলোড বন্ধ। নিরাপদ Storage bucket, file type/size validation, access policies ও retention policy না হওয়া পর্যন্ত নাগরিককে কাগজপত্র ইউনিয়ন পরিষদে জমা দিতে হবে।
- আবেদন অনুমোদন/বাতিলের কাজ সচিব ও প্রশাসক স্বাধীনভাবে করতে পারবেন; উদ্যোক্তা নিজ ইউনিয়নের আবেদন দেখতে পারবেন, কিন্তু সিদ্ধান্ত দিতে পারবেন না।
- আবেদন জমা ও tracking-এর public endpoint-এ IP-ভিত্তিক rate limit আছে। এটি CAPTCHA বা পূর্ণ abuse-prevention-এর বিকল্প নয়।

## Deployment gate

এই ব্রাঞ্চ production নয়। SQL 009, দুই Edge Function, Auth redirect, email delivery, public application, tracking, staff invite, MFA, cross-union isolation, backup/restore এবং audit flow live test না হওয়া পর্যন্ত বাস্তব নাগরিকের NID/জন্মনিবন্ধন/ঠিকানা/মোবাইল সংগ্রহ বা সরকারি সনদ ইস্যু করবেন না। QR certificate issue/verify এবং print layout এখনো পরবর্তী কাজ।
