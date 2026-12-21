/**
 * Configuration du projet Supabase.
 *
 * Remplace les deux valeurs ci-dessous par celles de TON projet Supabase :
 * Tableau de bord Supabase → Project Settings → API.
 * - "Project URL"      → CONFIG_SUPABASE_URL
 * - "anon public" key  → CONFIG_SUPABASE_ANON_KEY
 *
 * Ces valeurs ne sont pas secrètes au sens strict (elles sont visibles par
 * quiconque ouvre le site), c'est normal : la vraie protection vient des
 * règles d'accès (RLS) côté base de données, qui exigent d'être connecté
 * avec le compte partagé pour lire ou écrire quoi que ce soit.
 */
const CONFIG_SUPABASE_URL = "https://hckivtxhybuwgowvkosz.supabase.co";
const CONFIG_SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhja2l2dHhoeWJ1d2dvd3Zrb3N6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc3NTM2MzQsImV4cCI6MjExMzMyOTYzNH0.CS39hrhoJ0NFz0V5S8T5PIp9scgBdnHz1LU_qHvTus0";

/**
 * Email du compte partagé (créé dans Supabase, Authentication → Users), pour que
 * l'écran de connexion ne demande qu'un mot de passe. Ce n'est pas secret non plus :
 * sans le bon mot de passe, cet email seul ne permet de se connecter à rien.
 */
const CONFIG_COMPTE_EMAIL = "chasse@propriete-chasse.fr";
