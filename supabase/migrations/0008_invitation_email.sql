-- Invitation par e-mail : adresse de la personne invitée et cadeaux promis (pré-cochés à l'acceptation)
alter table invites add column if not exists email text;
alter table invites add column if not exists welcome boolean not null default true;
alter table invites add column if not exists tshirt boolean not null default false;
