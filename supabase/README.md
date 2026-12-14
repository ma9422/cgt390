# Supabase catalog database

This database stores the fictional product catalog and size/color variants. The storefront can read active catalog records without exposing a service-role key. Public database roles have no write policies.

## Set up the database

1. Create a Supabase project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. In the project, open **SQL Editor** and run `migrations/20261026215500_initial_catalog.sql`.
3. Run `seed.sql` in the SQL Editor to load the six fictional products and their variants.
4. Verify the setup by querying `public.products`, joining `public.categories` on `category_id`, and checking `public.product_variants`.

The seed script can be run again safely; it updates the existing catalog records rather than duplicating them.

## Tables

- `categories`: product categories such as Tops, Denim, and Dresses.
- `products`: product details, pricing, sale labels, and display palettes.
- `product_variants`: a product's size/color combinations, SKU, and prototype inventory count.

Row Level Security is enabled. Anonymous and authenticated storefront visitors can read categories, active products, and variants for active products. Writes are intentionally restricted until a trusted server-side write flow is implemented.

This creates the catalog schema and data only. The app's current add-to-bag interaction still stores its cart in browser local storage; it does not write cart data to Supabase.

## Secure profile setup

1. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from the Supabase project.
2. In the Supabase SQL Editor, run `migrations/20261214000000_secure_profiles.sql`.
3. Disable email/password signups or enable email confirmation according to the local assignment's needs in Supabase Authentication settings.

Profile updates go through `PATCH /api/profile`. The route gets the signed-in user from the server session and does not accept a user ID in the request body.

### Local security checklist

Create fictional users A and B in Supabase Auth, then get a bearer access token for each user.

```bash
curl -i -H "Authorization: Bearer $USER_B_TOKEN" http://localhost:3000/api/profile
```

For B to try reading/updating A's profile, passing A's ID as a body field must not identify A:

```bash
curl -i -X PATCH http://localhost:3000/api/profile \
  -H "Authorization: Bearer $USER_B_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"section":"details","id":"USER_A_ID","firstName":"Mallory","lastName":"Test","email":"b@example.com","phone":"123","birthday":""}'
```

Zod should reject unknown `id` and `role` fields. Test invalid values directly:

```bash
curl -i -X PATCH http://localhost:3000/api/profile \
  -H "Authorization: Bearer $USER_A_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"section":"details","firstName":"   ","lastName":"Test","email":"a@example.com","phone":"123","birthday":"","role":"admin","bio":"'"'"'5000-char-or-longer-string'"'"'"}'
```

A's own valid update should return `200`:

```bash
curl -i -X PATCH http://localhost:3000/api/profile \
  -H "Authorization: Bearer $USER_A_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"section":"details","firstName":"Alex","lastName":"Fiction","email":"a@example.com","phone":"555-0100","birthday":"1998-06-14"}'
```
