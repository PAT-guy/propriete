-- ============================================================================
-- Schéma de la base "Gestion de propriété forestière" pour Supabase.
-- À coller dans l'éditeur SQL de ton projet Supabase (onglet "SQL Editor"),
-- puis "Run". Ce script est rejouable sans danger (IF NOT EXISTS partout).
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Cadastre
-- ----------------------------------------------------------------------------

create table if not exists proprietaires (
    id uuid primary key default gen_random_uuid(),
    nom text not null,
    prenom text,
    adresse text,
    telephone text,
    email text,
    notes text,
    created_at timestamptz default now()
);

create table if not exists parcelles (
    id uuid primary key default gen_random_uuid(),
    nom text not null,
    reference_cadastrale text,
    commune text,
    lieu_dit text,
    surface_ha numeric,
    type_peuplement text,
    date_acquisition date,
    proprietaire_id uuid references proprietaires(id) on delete set null,
    contour jsonb,              -- polygone [[lat, lng], ...] tracé à la main sur la carte
    centre jsonb,                -- {"lat":..., "lng":...} pour centrer la carte rapidement
    notes text,
    created_at timestamptz default now()
);

create table if not exists essences_parcelle (
    id uuid primary key default gen_random_uuid(),
    parcelle_id uuid not null references parcelles(id) on delete cascade,
    essence text not null,
    surface_ha numeric,
    age_moyen int,
    notes text
);

-- ----------------------------------------------------------------------------
-- Chasse
-- ----------------------------------------------------------------------------

create table if not exists chasseurs (
    id uuid primary key default gen_random_uuid(),
    nom text not null,
    prenom text,
    telephone text,
    email text,
    numero_permis text,
    date_adhesion date,
    actif boolean default true,
    notes text,
    created_at timestamptz default now()
);

-- Assurance de chasse (ajoutée après la création initiale de la table).
alter table chasseurs add column if not exists assurance_assureur text;
alter table chasseurs add column if not exists assurance_numero_contrat text;
alter table chasseurs add column if not exists assurance_validite date;

create table if not exists especes_gibier (
    id uuid primary key default gen_random_uuid(),
    nom text not null unique
);

create table if not exists plans_chasse (
    id uuid primary key default gen_random_uuid(),
    saison text not null,
    espece_id uuid not null references especes_gibier(id),
    attribution int default 0,
    notes text
);

create table if not exists battues (
    id uuid primary key default gen_random_uuid(),
    date_battue date not null,
    secteur text,
    parcelle_id uuid references parcelles(id) on delete set null,
    responsable_id uuid references chasseurs(id) on delete set null,
    lieu_rdv text,
    heure_rdv text,
    contour jsonb,               -- zone battue tracée sur la carte
    parkings jsonb,               -- [{"nom":"Parking entrée nord","lat":...,"lng":...}, ...]
    postes jsonb,                 -- [{"nom":"Poste 1","lat":...,"lng":...}, ...]
    regles_securite text,
    instructions text,
    notes text,
    created_at timestamptz default now()
);

-- Battues prédéfinies ("modèles") : une battue sans date, avec ses traques et ses postes,
-- dont on tire une battue datée en un clic.
alter table battues alter column date_battue drop not null;
alter table battues add column if not exists est_modele boolean default false;
alter table battues add column if not exists nom_modele text;

-- Plan de chasse du jour : [{"id": <categories_chasse.id>, "autorise": true, "nombre": 3, "choix": ["Chevreuil","Chevrette"]}, ...]
alter table battues add column if not exists plan_jour jsonb;

-- Catégories de gibier avec leur sonnerie (cerf -8, biche, chevreuil...), modifiables dans le site.
create table if not exists categories_chasse (
    id uuid primary key default gen_random_uuid(),
    nom text not null,
    sonnerie text,                 -- texte libre affiché sur les documents imprimés (ex : "6")
    precisions jsonb,              -- choix possibles sur la ligne (ex : ["Chevreuil","Chevrette","Chevrillard"])
    ordre int default 0,
    created_at timestamptz default now()
);

-- Un nom ne doit exister qu'une fois : sans cette règle, deux appareils ouverts en même temps peuvent
-- chacun installer la liste de départ et la dupliquer entièrement (observé en usage réel).
do $$ begin
    alter table categories_chasse add constraint categories_chasse_nom_unique unique (nom);
exception
    when duplicate_object or duplicate_table then null;  -- déjà en place
    when unique_violation then null;  -- des doublons existent encore dans cette base : à supprimer à la main avant que la règle s'applique
end $$;

create table if not exists participants_battue (
    id uuid primary key default gen_random_uuid(),
    battue_id uuid not null references battues(id) on delete cascade,
    chasseur_id uuid not null references chasseurs(id) on delete cascade,
    poste text
);

create table if not exists prelevements (
    id uuid primary key default gen_random_uuid(),
    date_prelevement date not null,
    saison text not null,
    espece_id uuid not null references especes_gibier(id),
    chasseur_id uuid references chasseurs(id) on delete set null,
    battue_id uuid references battues(id) on delete set null,
    sexe text,
    poids_kg numeric,
    commentaire text
);

-- ----------------------------------------------------------------------------
-- Plans de battue détaillés : plusieurs traques par journée de battue,
-- chacune avec son propre tracé (mouvement, ligne des rabatteurs, parkings,
-- accès) et ses postes affectés à un chasseur.
-- ----------------------------------------------------------------------------

create table if not exists postes_chasse (
    -- Bibliothèque de postes réutilisables d'une traque à l'autre.
    id uuid primary key default gen_random_uuid(),
    nom text not null,
    lat double precision not null,
    lng double precision not null,
    notes text,
    created_at timestamptz default now()
);

create table if not exists traques (
    id uuid primary key default gen_random_uuid(),
    battue_id uuid not null references battues(id) on delete cascade,
    numero int not null default 1,
    nom text,
    parcelle_id uuid references parcelles(id) on delete set null,
    mouvement jsonb,              -- [[lat,lng], ...] ligne du mouvement de la traque
    ligne_rabatteurs jsonb,        -- [[lat,lng], ...] ligne de départ des rabatteurs
    parkings jsonb,                 -- [{"nom":...,"lat":...,"lng":...}, ...]
    acces jsonb,                     -- [{"nom":...,"lat":...,"lng":...}, ...]
    notes text,
    created_at timestamptz default now()
);

-- Tracés libres de la traque : [{"id","type","forme","points":[[lat,lng],...],"nom","notes","fleche"}, ...]
-- type : mouvement, rabatteurs, sens, trace, zone, interdite ; forme : ligne, courbe, polygone.
alter table traques add column if not exists elements jsonb;

-- Équipe de la traque : conducteur, chef (ou cheffe) de ligne, véhicules (texte libre).
alter table traques add column if not exists conducteur text;
alter table traques add column if not exists chef_de_ligne text;
alter table traques add column if not exists vehicules text;

-- Plan de chasse propre à cette traque (même format que battues.plan_jour).
-- Null = cette traque suit le plan de la battue ; non vide = elle a son propre plan.
alter table traques add column if not exists plan_jour jsonb;

-- Mises en page enregistrées du livret (A4 plié) et de la fiche de gestion (A4).
create table if not exists modeles_impression (
    id uuid primary key default gen_random_uuid(),
    type text not null,            -- "livret" ou "fiche" ("carton" : ancien format A5, retiré)
    nom text not null,
    config jsonb not null,         -- voir js/impression-blocs.js
    created_at timestamptz default now()
);

-- Versions enregistrées du plan de battue (retour en arrière).
create table if not exists versions_plan (
    id uuid primary key default gen_random_uuid(),
    battue_id uuid not null references battues(id) on delete cascade,
    nom text not null,
    contenu jsonb not null,       -- {"traques":[{"numero","nom","parcelle_id","notes","elements","parkings","acces","postes":[...]}]}
    created_at timestamptz default now()
);

create table if not exists postes_traque (
    -- Un poste placé sur la carte pour une traque précise, éventuellement
    -- rattaché à un poste de la bibliothèque, et affecté à un chasseur.
    id uuid primary key default gen_random_uuid(),
    traque_id uuid not null references traques(id) on delete cascade,
    poste_id uuid references postes_chasse(id) on delete set null,
    nom text not null,
    lat double precision not null,
    lng double precision not null,
    chasseur_id uuid references chasseurs(id) on delete set null,
    created_at timestamptz default now()
);

alter table prelevements add column if not exists traque_id uuid references traques(id) on delete set null;

-- Plan de chasse de la saison et prélèvements : par catégorie (Cerf -8, Biche...). L'espèce devient facultative.
alter table plans_chasse add column if not exists categorie_id uuid references categories_chasse(id) on delete set null;
alter table prelevements add column if not exists categorie_id uuid references categories_chasse(id) on delete set null;
alter table plans_chasse alter column espece_id drop not null;
alter table prelevements alter column espece_id drop not null;

-- Poste (nom) où l'animal a été prélevé, noté à la saisie rapide.
alter table prelevements add column if not exists poste text;

-- ----------------------------------------------------------------------------
-- Travaux forestiers
-- ----------------------------------------------------------------------------

create table if not exists prestataires (
    id uuid primary key default gen_random_uuid(),
    nom text not null,
    specialite text,
    contact text,
    telephone text,
    email text,
    notes text
);

create table if not exists chantiers (
    id uuid primary key default gen_random_uuid(),
    titre text not null,
    type_travaux text not null,
    statut text default 'Planifié',
    parcelle_id uuid references parcelles(id) on delete set null,
    prestataire_id uuid references prestataires(id) on delete set null,
    date_debut date,
    date_fin_prevue date,
    date_fin_reelle date,
    cout_estime numeric,
    cout_reel numeric,
    description text,
    contour jsonb,                -- zone de chantier tracée sur la carte
    points_interet jsonb,         -- [{"nom":"Accès engins","lat":...,"lng":...}, ...]
    created_at timestamptz default now()
);

-- Compléments : numéro de bracelet, validation du permis, vente de bois, prochaine intervention sur une parcelle.
-- Le site les affiche seulement quand la dernière colonne de cette liste existe : garder cet ordre.
alter table prelevements add column if not exists bracelet text;
alter table chasseurs add column if not exists permis_validation_saison text;   -- ex : "2026-2027"
alter table chantiers add column if not exists volume_bois_m3 numeric;
alter table chantiers add column if not exists recette_bois numeric;
alter table parcelles add column if not exists prochaine_intervention text;
alter table parcelles add column if not exists prochaine_intervention_date date;

-- ----------------------------------------------------------------------------
-- Finances et documents
-- ----------------------------------------------------------------------------

create table if not exists cotisations (
    id uuid primary key default gen_random_uuid(),
    chasseur_id uuid not null references chasseurs(id) on delete cascade,
    saison text not null,
    montant numeric not null,
    date_paiement date,
    statut text default 'En attente',
    notes text
);

create table if not exists factures (
    id uuid primary key default gen_random_uuid(),
    numero text,
    description text,
    montant numeric not null,
    date_emission date,
    date_echeance date,
    statut text default 'En attente',
    chantier_id uuid references chantiers(id) on delete set null,
    prestataire_id uuid references prestataires(id) on delete set null
);

create table if not exists baux_chasse (
    id uuid primary key default gen_random_uuid(),
    locataire text not null,
    perimetre text,
    date_debut date,
    date_fin date,
    montant_annuel numeric,
    notes text
);

create table if not exists documents (
    id uuid primary key default gen_random_uuid(),
    titre text not null,
    type_document text default 'Autre',
    chemin_fichier text not null,     -- chemin dans le bucket Supabase Storage "documents"
    date_ajout date default current_date,
    parcelle_id uuid references parcelles(id) on delete set null,
    chantier_id uuid references chantiers(id) on delete set null,
    chasseur_id uuid references chasseurs(id) on delete set null
);

-- ----------------------------------------------------------------------------
-- Terrain (équipements), animaux sur le plan, gestion du domaine, consignes signées.
-- ----------------------------------------------------------------------------

-- Clôtures, miradors, étangs, digues, ponts, barrières, allées...
create table if not exists equipements (
    id uuid primary key default gen_random_uuid(),
    type text not null,
    nom text not null,
    etat text not null default 'bon',     -- bon, a_reparer, interdit
    lat double precision,
    lng double precision,
    forme jsonb,                          -- [[lat,lng], ...] pour une ligne ou une surface
    annee_pose int,
    date_verification date,
    prochaine_action text,
    prochaine_action_date date,
    notes text,
    created_at timestamptz default now()
);

create table if not exists equipement_photos (
    id uuid primary key default gen_random_uuid(),
    equipement_id uuid not null references equipements(id) on delete cascade,
    image text not null,                  -- photo réduite, au format data:image/jpeg
    created_at timestamptz default now()
);

-- Animaux marqués sur le plan : tombé, récupéré, blessé à rechercher, non retrouvé.
-- Ce n'est pas le tableau de chasse : un animal blessé ne compte pas comme un prélèvement.
create table if not exists animaux (
    id uuid primary key default gen_random_uuid(),
    date_tir date not null,
    saison text not null,
    battue_id uuid references battues(id) on delete set null,
    traque_id uuid references traques(id) on delete set null,
    categorie_id uuid references categories_chasse(id) on delete set null,
    chasseur_id uuid references chasseurs(id) on delete set null,
    etat text not null default 'tombe',
    lat double precision not null,
    lng double precision not null,
    conducteur text,
    telephone_conducteur text,
    notes text,
    created_at timestamptz default now()
);

create table if not exists consignes_signees (
    id uuid primary key default gen_random_uuid(),
    chasseur_id uuid not null references chasseurs(id) on delete cascade,
    saison text not null,
    date_signature date not null,
    created_at timestamptz default now()
);

-- Échéances saisies à la main (assurance du domaine, impôts, contrôle...).
create table if not exists echeances (
    id uuid primary key default gen_random_uuid(),
    titre text not null,
    date_echeance date not null,
    chaque_annee boolean default false,
    notes text,
    created_at timestamptz default now()
);

-- Recettes et dépenses qui ne viennent ni d'un chantier ni d'un bail.
create table if not exists operations (
    id uuid primary key default gen_random_uuid(),
    date_operation date not null,
    sens text not null default 'depense',  -- depense ou recette
    poste text not null,
    libelle text,
    montant numeric not null,
    created_at timestamptz default now()
);

-- Fichier d'un document (bail, assurance, plan...), gardé dans la base pour être sauvegardé avec elle.
create table if not exists documents_contenu (
    id uuid primary key default gen_random_uuid(),
    document_id uuid not null references documents(id) on delete cascade,
    contenu text not null,
    created_at timestamptz default now()
);

alter table baux_chasse add column if not exists nature text default 'Chasse';
alter table prelevements add column if not exists declare_le date;

-- ----------------------------------------------------------------------------
-- Sécurité (RLS) : accès réservé à l'unique compte partagé.
-- Toute personne connectée avec ce compte peut tout lire et tout écrire ;
-- personne d'autre (anonyme, sans connexion) ne peut rien faire.
-- ----------------------------------------------------------------------------

do $$
declare
    table_name text;
begin
    for table_name in
        select unnest(array[
            'proprietaires', 'parcelles', 'essences_parcelle',
            'chasseurs', 'especes_gibier', 'plans_chasse', 'battues',
            'participants_battue', 'prelevements',
            'postes_chasse', 'traques', 'postes_traque', 'versions_plan', 'modeles_impression', 'categories_chasse',
            'prestataires', 'chantiers',
            'cotisations', 'factures', 'baux_chasse', 'documents',
            'equipements', 'equipement_photos', 'animaux', 'consignes_signees', 'echeances', 'operations', 'documents_contenu'
        ])
    loop
        execute format('alter table %I enable row level security;', table_name);
        execute format('drop policy if exists acces_authentifie on %I;', table_name);
        execute format(
            'create policy acces_authentifie on %I for all using (auth.role() = ''authenticated'') with check (auth.role() = ''authenticated'');',
            table_name
        );
    end loop;
end $$;

-- ----------------------------------------------------------------------------
-- Lien de consultation (lecture seule), sans connexion : un chasseur reçoit un lien
-- vers SA battue (plan, postes, consignes) sans avoir le compte partagé, donc sans
-- pouvoir rien modifier ni voir les autres battues. Un jeton secret par battue en
-- fait office de mot de passe ; le régénérer invalide l'ancien lien.
--
-- Ces fonctions tournent avec les droits de leur propriétaire (security definer),
-- qui n'est pas soumis aux politiques ci-dessus : c'est volontaire, c'est ce qui
-- permet à « anon » (aucune connexion) de lire exactement ces colonnes-là, rien
-- d'autre. Sans jeton valable, chaque fonction renvoie un résultat vide.
-- ----------------------------------------------------------------------------

alter table battues add column if not exists jeton_lecture uuid not null default gen_random_uuid();

do $$ begin
    alter table battues add constraint battues_jeton_lecture_unique unique (jeton_lecture);
exception
    when duplicate_object or duplicate_table then null;
end $$;

create or replace function battue_par_jeton(p_jeton uuid)
returns table (
    id uuid, date_battue date, secteur text, lieu_rdv text, heure_rdv text,
    regles_securite text, instructions text, plan_jour jsonb, responsable_nom text
)
language sql security definer set search_path = public stable as $$
    select b.id, b.date_battue, b.secteur, b.lieu_rdv, b.heure_rdv,
           b.regles_securite, b.instructions, b.plan_jour,
           case when r.id is null then null when r.prenom is not null then r.prenom || ' ' || r.nom else r.nom end
    from battues b
    left join chasseurs r on r.id = b.responsable_id
    where b.jeton_lecture = p_jeton;
$$;

-- Le type de retour a changé (plan_jour) : Postgres refuse de le remplacer sans supprimer l'ancienne version.
drop function if exists traques_par_jeton(uuid);
create or replace function traques_par_jeton(p_jeton uuid)
returns table (
    id uuid, numero int, nom text, mouvement jsonb, ligne_rabatteurs jsonb,
    parkings jsonb, acces jsonb, notes text, elements jsonb,
    conducteur text, chef_de_ligne text, vehicules text, plan_jour jsonb
)
language sql security definer set search_path = public stable as $$
    select t.id, t.numero, t.nom, t.mouvement, t.ligne_rabatteurs, t.parkings, t.acces,
           t.notes, t.elements, t.conducteur, t.chef_de_ligne, t.vehicules, t.plan_jour
    from traques t
    join battues b on b.id = t.battue_id
    where b.jeton_lecture = p_jeton
    order by t.numero;
$$;

create or replace function postes_par_jeton(p_jeton uuid)
returns table (id uuid, traque_id uuid, nom text, lat double precision, lng double precision, chasseur_nom text)
language sql security definer set search_path = public stable as $$
    select pt.id, pt.traque_id, pt.nom, pt.lat, pt.lng,
           case when c.id is null then null when c.prenom is not null then c.prenom || ' ' || c.nom else c.nom end
    from postes_traque pt
    join traques t on t.id = pt.traque_id
    join battues b on b.id = t.battue_id
    left join chasseurs c on c.id = pt.chasseur_id
    where b.jeton_lecture = p_jeton;
$$;

-- Catégories de gibier (plan de chasse, signaux) : pas propres à une battue, mais réservées
-- quand même à qui tient un jeton valable (aucune lecture anonyme sans lien).
create or replace function categories_par_jeton(p_jeton uuid)
returns setof categories_chasse
language sql security definer set search_path = public stable as $$
    select c.* from categories_chasse c
    where exists (select 1 from battues b where b.jeton_lecture = p_jeton)
    order by c.ordre;
$$;

-- Contour de la traque (parcelle), pour calculer la zone de tir de chaque poste sur le lien des chasseurs.
-- La parcelle de la battue ne sert que s'il n'y a qu'une traque.
create or replace function contours_par_jeton(p_jeton uuid)
returns table (traque_id uuid, contour jsonb)
language sql security definer set search_path = public stable as $$
    select t.id, p.contour
    from traques t
    join battues b on b.id = t.battue_id
    join parcelles p on p.id = coalesce(t.parcelle_id,
        case when (select count(*) from traques x where x.battue_id = b.id) = 1 then b.parcelle_id end)
    where b.jeton_lecture = p_jeton and p.contour is not null;
$$;
revoke all on function contours_par_jeton(uuid) from public;
grant execute on function contours_par_jeton(uuid) to anon;

revoke all on function battue_par_jeton(uuid) from public;
revoke all on function traques_par_jeton(uuid) from public;
revoke all on function postes_par_jeton(uuid) from public;
revoke all on function categories_par_jeton(uuid) from public;
grant execute on function battue_par_jeton(uuid) to anon;
grant execute on function traques_par_jeton(uuid) to anon;
grant execute on function postes_par_jeton(uuid) to anon;
grant execute on function categories_par_jeton(uuid) to anon;

-- Nom et blason du domaine (page « Mon domaine »), affichés en tête du lien des chasseurs.
create or replace function identite_par_jeton(p_jeton uuid)
returns table (config jsonb)
language sql security definer set search_path = public stable as $$
    select m.config from modeles_impression m
    where m.type = 'identite' and exists (select 1 from battues b where b.jeton_lecture = p_jeton)
    order by m.created_at desc
    limit 1;
$$;
revoke all on function identite_par_jeton(uuid) from public;
grant execute on function identite_par_jeton(uuid) to anon;

-- ----------------------------------------------------------------------------
-- Données de référence (espèces de gibier courantes)
-- ----------------------------------------------------------------------------

insert into especes_gibier (nom)
select nom from (values ('Chevreuil'), ('Sanglier'), ('Cerf'), ('Daim'), ('Renard'), ('Lièvre'), ('Faisan')) as v(nom)
where not exists (select 1 from especes_gibier where especes_gibier.nom = v.nom);

-- ----------------------------------------------------------------------------
-- Stockage des documents : bucket privé "documents"
-- (le bucket lui-même se crée depuis l'onglet Storage de Supabase, voir README)
-- ----------------------------------------------------------------------------
