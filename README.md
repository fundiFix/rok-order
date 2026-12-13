# ROK ORDER

Mfumo wa Kiswahili wa usimamizi wa vibali, oda, wateja, stock na sahihi.

## Muundo
- `src/` — programu ya tovuti
- `supabase/schema.sql` — jedwali na sera za awali za database
- `.github/workflows/deploy.yml` — GitHub Pages deployment

## Muhimu kabla ya kutumia
Huu ni mwanzo wa mradi (starter), si mfumo uliokamilika kwa matumizi ya biashara. Unahitaji Supabase project, database setup, ukaguzi wa ruhusa na majaribio kabla ya kuweka taarifa halisi.

## Hatua za usanidi
1. Tengeneza project mpya kwenye https://supabase.com/
2. Fungua SQL Editor na utekeleze `supabase/schema.sql`.
3. Tengeneza akaunti za watumiaji kupitia Authentication.
4. Tengeneza profile ya kila mtumiaji kwenye `profiles` kwa role `boss` au `assistant`. Akaunti ya kwanza ya Boss inapaswa kuanzishwa kwa njia salama ya admin; usiache usajili wa wazi wa Boss.
5. Weka GitHub repository secrets `VITE_SUPABASE_URL` na `VITE_SUPABASE_ANON_KEY`.
6. Kwenye GitHub: Settings → Pages → Build and deployment → Source: GitHub Actions.
7. Push mabadiliko kwenye branch `main`.

## Kukimbiza kwenye kompyuta
```bash
npm install
cp .env.example .env
npm run dev
```

## Usalama
Usiweke Supabase `service_role` key kwenye frontend. Ruhusa za database zinahitaji kukaguliwa na kuimarishwa kabla ya production. Sahihi za wateja ni ushahidi wa biashara; hakikisha mteja anaona na kukubali taarifa zote kabla ya kusaini, na linda ufikiaji wa picha/data za sahihi.
