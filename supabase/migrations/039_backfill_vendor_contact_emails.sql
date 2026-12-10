-- Backfill contact_email for existing vendors that have had null contact_email
-- since launch, blocking Ali (the account-manager outreach agent) from ever
-- reaching them. New vendors get a contact_email automatically going
-- forward (content-agent's own research step), but these 202 pre-existing
-- rows never went through that step.
--
-- Emails below were found by fetching each vendor's own public website and
-- extracting a genuinely published contact address (a visible "Contact us"
-- page, footer, or mailto: link) — never guessed or constructed. Vendors
-- whose site had no visible email, returned Cloudflare-obfuscated text, is
-- an Instagram-only listing, is a page for a large international hotel
-- chain (where a generic corporate address isn't a real per-property
-- contact), or where the found address looked like a mismatched/unrelated
-- domain, were left untouched (contact_email stays null) rather than risk
-- a wrong email. This covers 86 of the 202 null rows; the remainder needs
-- either a manual look or a future, more thorough pass.
update vendors set contact_email = v.email
from (values
  ('f766ba47-39ad-44cc-8527-386a42c1a08f'::uuid, 'info@4starsint.com'),
  ('e3374043-2684-4725-876a-d196c58ef9d8'::uuid, 'info@abclimousinebh.com'),
  ('4ea8f2ba-5b71-479b-90ae-0bcd39529449'::uuid, 'info@abctksa.com'),
  ('f1a65e4f-6dbd-4203-a5af-1e58d41e208d'::uuid, 'info@abctksa.com'),
  ('6f4b2a5b-037e-435c-9cd2-d230345d6a92'::uuid, 'info@abuvillaqatar.com'),
  ('0d2d5b34-558f-47f2-a95c-53e814737483'::uuid, 'info@abuvillaqatar.com'),
  ('3a029c0b-49c8-40d2-97a9-4cc496299851'::uuid, 'info@ainaphotography.com'),
  ('f4a557dc-5b04-498a-85ac-801141d128b1'::uuid, 'info@alburaqtransport.com'),
  ('100a12e1-0290-4f4b-a60b-fadea86b99c5'::uuid, 'info@alfatehtransport.com'),
  ('adf38c01-3cca-49bc-b476-4b10cc5847da'::uuid, 'info@aljazeeraint.com'),
  ('97892964-5aed-41bc-926c-ac1bc57a7b03'::uuid, 'info@anorrisevents.com'),
  ('275d3647-f3b0-4361-8d14-4ab2f6e90909'::uuid, 'events@apexqatar.com'),
  ('b1ab38cc-7a8f-4369-a770-5b2ff21cafe7'::uuid, 'events@apexqatar.com'),
  ('f958e428-11e5-4916-95c3-f39f174e1ffc'::uuid, 'info@arabstqatar.com'),
  ('53d9eaa8-b841-40da-b00d-347e25ae1932'::uuid, 'info@artistrelatedgroup.com'),
  ('0cc41e13-83f8-413e-9aa4-7b77d27c540e'::uuid, 'info@artistrelatedgroup.com'),
  ('e25038a6-5d30-4eb3-92e6-60dad1ed1c1d'::uuid, 'info@asmaadvertising.com'),
  ('f936a36b-3022-4e52-bad1-c6896a74afb1'::uuid, 'operations@astarlimousineqa.com'),
  ('b2719f9b-5114-48b0-b9b1-b9ae8c9d0344'::uuid, 'atomsqatar@gmail.com'),
  ('c7f90876-cfbb-4453-8381-1eeda059de87'::uuid, 'info@aviondubai.com'),
  ('9bcb6462-0710-4095-b18c-2ac053f430c9'::uuid, 'info@baguettering.sa'),
  ('d87f3a7e-e685-4460-9994-b08fd32e00bd'::uuid, 'info@bahrainflowersbh.com'),
  ('6d8092f9-d2d3-470a-9d14-58e48214ac99'::uuid, 'info@colourcodesign.ae'),
  ('96ba0d32-b5f1-488a-b74d-7bd34f8b6c4c'::uuid, 'info@combocatering.com'),
  ('019c06aa-d082-4178-b5bb-d50021528cf8'::uuid, 'info@danceitoutdubai.com'),
  ('b8affa87-780d-4913-8653-3561a35f6638'::uuid, 'info@dcprint-ksa.com'),
  ('8111088f-61f7-4262-b390-b319ee6a4122'::uuid, 'info@dcprint-ksa.com'),
  ('771b924d-3a32-4867-b38d-e85db705e843'::uuid, 'info@divagroup.qa'),
  ('6a45fc95-e08e-41e0-a9ba-3dfa4a66cfe1'::uuid, 'info@dohacab.com'),
  ('76ac8328-8a9d-49b0-bfdc-88adac89f923'::uuid, 'contact@dreamboxme.com'),
  ('db280e2e-16ea-45a5-a000-3b58a42d8d95'::uuid, 'maxshatrov@gmail.com'),
  ('6407b880-312e-459e-8a05-38fd18565b18'::uuid, 'info@empirelimobh.com'),
  ('3316aebb-0acd-4989-a70d-9396779a6d0c'::uuid, 'igrab@erth.ae'),
  ('f5c258a2-52fb-4a6b-a138-df0cd3d13d18'::uuid, 'info@eventimages.me'),
  ('d8382755-a286-4029-be8f-3f8ce171c3d9'::uuid, 'info@fairwayuae.com'),
  ('2550fe81-f73f-461a-bb1b-d7d61051f7d0'::uuid, 'info@floweremporiumkuwait.com'),
  ('6cb658d0-15ba-489c-8154-172d0259c261'::uuid, 'admin@globallimouae.com'),
  ('445c4190-9d5d-417f-b509-d27e11959c2b'::uuid, 'info@goldenfalcongroup.com'),
  ('2b413ea1-cfb5-4046-b80f-9239570e35ff'::uuid, 'sales@grafdom.com'),
  ('d301c49d-98ff-4b68-bd73-a68fa42a54d1'::uuid, 'info@q8grandlimo.com'),
  ('aa0eeac9-d24c-454d-b5f8-d1be56bebfc7'::uuid, 'info@q8grandlimo.com'),
  ('f1636de3-c6cf-4dd6-bf2d-083bbed4d5e3'::uuid, 'hg@high-glamour.com'),
  ('44f95469-2282-45fa-8946-2c6a778363a6'::uuid, 'hg@high-glamour.com'),
  ('8813783a-586f-4e4f-940a-050d5532566a'::uuid, 'sales@jannatevents.com'),
  ('72d7a443-5ca2-4869-b518-5247428e76b9'::uuid, 'order@jowanprint.com.sa'),
  ('9b6653b4-e617-4769-83a9-3642704c2dd2'::uuid, 'info@kaiabh.com'),
  ('b9641443-c721-410c-99d5-8bdca7ce93cb'::uuid, 'info@kataralimousine.com'),
  ('00d81235-7fc5-4f4f-af63-24b69022191b'::uuid, 'events@luxurymomentsdxb.com'),
  ('b717b89e-64fd-4138-9f27-48d1b6adfab1'::uuid, 'info@maisondesfleurs.com'),
  ('aecde334-9e4d-4a3e-80b9-5937a1c54615'::uuid, 'info@maisondesfleursksa.com'),
  ('5759d5b2-6585-4c08-9b43-191444769909'::uuid, 'mallik@mallikphotography.com'),
  ('b0400a4e-e3fe-492a-94fb-8081eb97ce53'::uuid, 'hello@melrish.com'),
  ('3f6366ca-ef31-4a03-bf04-20e125b159de'::uuid, 'info@mseventsdecor.ae'),
  ('b995e6b6-d22d-455b-b2bc-9690e473bdde'::uuid, 'mufgraphy@gmail.com'),
  ('0e5f4a2e-10de-40f2-8e5d-037834d41d25'::uuid, 'admin@phoenixlas.com'),
  ('a5290475-0b9c-4c32-b2cf-e27bc01ae999'::uuid, 'info@pixelgulf.com'),
  ('18b044f2-00f9-40dd-9e9d-fdb5bb91ae90'::uuid, 'events@pixelsav.ae'),
  ('7759dd3a-8678-4ddd-a699-41c06937ed91'::uuid, 'info@playlistentertainmentbahrain.com'),
  ('463e69fc-4ed8-4091-9529-2de72e0b52ce'::uuid, 'hussein@premiumevents-sa.com'),
  ('30d2a94a-9ad1-48a1-874d-5a229666ce0f'::uuid, 'info@princeav.com'),
  ('bb00f033-5ebb-49c7-9b32-f9b934a1c3f2'::uuid, 'info@princeav.com'),
  ('12180113-e9bf-463b-a73b-e291b0258b62'::uuid, 'info@printecqatar.com'),
  ('7f4c64e1-e515-41b1-88ed-09ff53d77135'::uuid, 'hello@quebe.co'),
  ('e5a4b323-8bab-449b-b864-a8509ffab354'::uuid, 'info@rainlight.ae'),
  ('daf22e77-2ab8-43c9-a971-bb01bd236c8e'::uuid, 'info@redxmedia.ae'),
  ('0bb9747d-e5b6-4b9f-8bcb-3a98af1bc2be'::uuid, 'info@riyadhprints.com'),
  ('6bd8c9b7-10e9-49bc-9a90-e13a4ceaa8ff'::uuid, 'info@silverspoonksa.com'),
  ('8499cfb9-0790-4582-a8ae-d649843d43d7'::uuid, 'info@silverspoonksa.com'),
  ('a997d149-571c-4987-b1c9-413e5cf60c48'::uuid, 'info@silverspoonksa.com'),
  ('5725620b-3341-48b5-80da-d610651729ea'::uuid, 'hello@singaporeflw.com'),
  ('16f0deff-a901-4bd1-9d67-57a1ed738f58'::uuid, 'enquiries@sole.iconic-cm.com'),
  ('f3edb1aa-136b-40ce-b203-5248ad93ac8b'::uuid, 'info@symphonydoha.com'),
  ('3901c12e-9b3a-4493-ba91-928a2ba88eed'::uuid, 'info@talintransportation.com'),
  ('4a4d7e9a-dd7b-4673-bbfd-d249350c9e47'::uuid, 'info@teameventskw.com'),
  ('cc4cf5e0-37d6-4aa0-a08d-9c19e5d7cd18'::uuid, 'thedesidjcompany@gmail.com'),
  ('ac2a88de-62b3-4f93-a546-e5f95e409017'::uuid, 'admin@thephotographyco.ae'),
  ('04c8252c-db39-442e-a3e0-77f8dcfc69a1'::uuid, 'info@wanaanbahrain.com'),
  ('b0543c25-100e-4838-a884-5cd851e37ef9'::uuid, 'booking@wellcarelimo.com'),
  ('7e93063a-da92-4fe0-85a8-7de22551a1e7'::uuid, 'reservations@wwlimo.com'),
  ('54092741-ea35-48c8-8a70-377f455275dc'::uuid, 'reservations@wwlimo.com'),
  ('21abfa1b-e059-4434-b1e9-eb0a959979d6'::uuid, 'reservations@wwlimo.com'),
  ('3baef241-3667-4190-9312-e2517b9915f3'::uuid, 'bahrain@wyndhamgrandbh.com'),
  ('b568b732-7b45-4f48-838b-0021c60875f8'::uuid, 'info@zeejprint.com'),
  ('f0654664-a465-4b46-91e5-9b2203aef37f'::uuid, 'info@zeejprint.com'),
  ('667b76d2-a2df-401d-b42b-3a621a4768b8'::uuid, 'hello@zestphotographs.com')
) as v(id, email)
where vendors.id = v.id and vendors.contact_email is null;
