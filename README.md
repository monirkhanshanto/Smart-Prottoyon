# স্মার্ট প্রত্যয়ন — GitHub Pages Public Preview

এটি GitHub Pages-এ প্রকাশের জন্য একটি নিরাপদ **পাবলিক প্রিভিউ প্যাকেজ**। এতে কেবল পরিচিতিমূলক হোমপেজ ও ২২টি সেবার ক্যাটালগ আছে।

## প্রকাশের নিয়ম
1. ZIP Extract করুন।
2. GitHub-এ একটি নতুন Public repository তৈরি করুন।
3. এই ফোল্ডারের ভেতরের সব ফাইল repository-র root-এ Upload files দিয়ে আপলোড করুন।
4. Commit changes করুন।
5. Repository → Settings → Pages → Deploy from a branch → `main` → `/ (root)` → Save নির্বাচন করুন।

## গুরুত্বপূর্ণ সীমাবদ্ধতা
- এটি **লাইভ আবেদন ব্যবস্থা নয়**। আবেদন ফরম, আবেদন ট্র্যাকিং, সনদ যাচাই, কর্মকর্তা লগইন ও ড্যাশবোর্ড ইচ্ছাকৃতভাবে অন্তর্ভুক্ত করা হয়নি।
- কোনো নাগরিকের ব্যক্তিগত তথ্য এই প্রিভিউতে দেবেন না।
- V4-এর পুরোনো লোকাল ডেমো লগইন, ডেমো পাসওয়ার্ড, ডেমো API/server, পরীক্ষামূলক SQL ও Supabase admin/staff প্যানেল এই পাবলিক প্যাকেজে রাখা হয়নি।
- Supabase-এর TEST-ONLY V5 টেবিলকে বাস্তব নাগরিক আবেদন বা সরকারি সনদ হিসেবে ব্যবহার করা যাবে না।
- বাস্তব সেবা চালুর আগে অনুমোদন, production database/API, server-side validation, RLS/JWT live testing, file privacy, audit, backup, QR verification এবং security review সম্পন্ন করতে হবে।

এই প্যাকেজটি ডিজাইন/সেবা-ক্যাটালগের পাবলিক প্রিভিউ; production release নয়।
