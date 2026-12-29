-- Feature 007: final service catalog seeded from constants/packages-data.ts.
-- Only fields required by service_catalog are kept: category, name, description,
-- price_cents, duration_minutes and per-category sort order.

do $$
declare
  v_owner_id uuid;
begin
  select id
  into v_owner_id
  from auth.users
  order by created_at
  limit 1;

  if v_owner_id is null then
    raise notice 'Catálogo final omitido: no hay una cuenta propietaria en auth.users.';
    return;
  end if;

  -- Remove the old classic seed placeholder and the Feature 006 test leftover.
  delete from public.service_catalog
  where owner_id = v_owner_id
    and name in ('Básico', 'Prueba 006');

  insert into public.service_catalog (
    owner_id,
    category,
    name,
    description,
    price_cents,
    duration_minutes,
    sort_order,
    is_active
  )
  values
    (v_owner_id, 'classic_themed', 'Paquete Básico', 'Incluye: Animadora vestida de acorde a los colores de la temática; Asistente de sonido; Equipo de sonido 8'' + Micrófono inalámbrico; Juegos divertidos y recreativos (circuitos); Canta juegos con accesorios; Mini hora loca; Rompe la piñata; Happy Birthday. Regalos: Globos pencil; Bola de luz rítmica; Bazooka de burbujas; Bombarda.', 25000, 90, 1, true),
    (v_owner_id, 'classic_themed', 'Mi Fiesta', 'Incluye: Animadora vestida de acorde a la temática; Muñeco temático o bailarín(a); Asistente de sonido / Coordinador; Equipo de sonido 8'' + Micrófono inalámbrico; Juegos divertidos y recreativos (circuitos); Canta juegos con accesorios; Mini hora loca; Rompe la piñata; Happy Birthday. Regalos: Globos pencil; Bola de luz rítmica; Bazooka de burbujas; Bombarda; AnggelyStickers para nombres. Cortesías: Túnel Mágico.', 39900, 90, 2, true),
    (v_owner_id, 'classic_themed', 'Super Fiesta', 'Incluye: Animadora vestida de acorde a la temática; Bailarín(a) temático; Muñeco o personaje temático; Sonidista bailarín(a); Equipo de sonido + Micrófono inalámbrico; Juegos divertidos y recreativos (circuitos); Canta juegos con accesorios; Mini hora loca; Rompe la piñata; Happy Birthday. Regalos: Globos pencil; Bola de luz rítmica; Bazooka de burbujas; Pulseras LED; AnggelyStickers para nombre. Cortesías: Encapsulador de burbujas; Túnel Mágico.', 55900, 120, 3, true),
    (v_owner_id, 'classic_themed', 'Mega Fiesta', 'Incluye: Animadora vestida de acorde a la temática; 4 Bailarines o 2 muñecos temáticos; Asistente de sonido / Coordinador; Equipo de sonido + Micrófono inalámbrico; Juegos divertidos y recreativos (circuitos); Canta juegos con accesorios; Mini hora loca; Rompe la piñata; Happy Birthday. Regalos: Globos pencil; Bola de luz rítmica; Bazooka de burbujas; AnggelyStickers para nombre; Pulseras LED; Cuenta cuentos con títeres. Cortesías: Túnel Mágico; 2 Bombardas; Pitos y matracas.', 69900, 120, 4, true),
    (v_owner_id, 'classic_themed', 'Fiesta Premium', 'Incluye: Animadora vestida de acorde a la temática; 2 Bailarin(e)s; 4 Muñecos o personajes temáticos; Encapsulador de burbujas con pomperos; Asistente de sonido / Coordinador; Equipo de sonido + Micrófono inalámbrico; Juegos divertidos y recreativos (circuitos); Canta juegos con accesorios; Mini hora loca; Rompe la piñata; Happy Birthday. Regalos: Accesorios para hora loca (globos pencil, 2 bombardas, 24 pitos y 24 matracas); Bola de luz rítmica; Bazooka de burbujas; AnggelyStickers para nombre; 1 Arlequín para Mini Hora Loca. Cortesías: Túnel Mágico; Cañón lanza confetti; Cuenta cuentos con títeres.', 89900, 150, 5, true),
    (v_owner_id, 'classic_themed', 'Mega Fiesta Premium', 'Incluye: Animadora totalmente caracterizada con la temática; 6 Bailarines temáticos; 4 Muñecos temáticos (segundo tiempo); Bailes con coreografías; Encapsulador de burbujas con pomperos; Canta y gana con módulo; Máquina de humo; Asistente de sonido / Coordinador; Equipo de sonido 15'' + Micrófono inalámbrico; Juegos divertidos y recreativos (circuitos); Canta juegos con accesorios; Mini hora loca; Rompe la piñata; Happy Birthday con torta de burbujas. Regalos: 40 minutos de caritas pintadas o Glitter Bar con pedrería; Accesorios para hora loca (globos pencil, 2 bombardas, 24 pitos y 24 matracas); 2 Bolas de luz rítmica; 1 Luz láser; Bazooka de burbujas; AnggelyStickers para nombre; 1 Arlequín para Mini Hora Loca. Cortesías: Túnel Mágico; Cañón lanza confetti.', 129900, 150, 6, true),
    (v_owner_id, 'huntrix', 'Huntrix Básico', 'Incluye: Animadora Rumi caracterizada; Equipo de sonido 8'' + Micrófono inalámbrico; Asistente de sonido; Juegos de competencia; Canta juegos con accesorios; Torta de burbujas; Pistola de burbujas; Hora loca; Rompe la piñata; Cantamos Happy Birthday. Regalos: 25 Globos pencil; Bola de luz rítmica.', 31900, 90, 1, true),
    (v_owner_id, 'huntrix', 'Huntrix Medio', 'Incluye: Animadora Rumi caracterizada; 2 señoritas caracterizadas (Zoey y Mira); Equipo de sonido + Micrófono inalámbrico; Asistente de sonido; Juegos de competencia con implementos (circuito); Canta juegos con accesorios; Torta de burbujas; Bazooka de burbujas; Hora loca; Rompe la piñata; Cantamos Happy Birthday. Regalos: 25 Globos pencil; 30 stickers para nombre; Bola de luz rítmica.', 54900, 90, 2, true),
    (v_owner_id, 'huntrix', 'Huntrix Deluxe', 'Incluye: Animadora vestida a corde a los colores de la temática; 3 Personajes Huntrix: Rumi, Zoey y Mira; Equipo de sonido + Micrófono inalámbrico; Asistente de sonido; Juegos de competencia con implementos (circuito); Bailes y coreografías; Canta juegos con accesorios; Torta de burbujas; Cañón lanza confetti; Máquina de humo para presentación y bailes; Túnel Mágico; Bazooka de burbujas; Hora Loca; Rompe la piñata; Cantamos Happy Birthday. Regalos: 30 minutos de caritas pintadas; 30 Globos pencil; 24 pitos y 24 matracas; 30 stickers para nombre; Bola de luz rítmica.', 69900, 150, 3, true),
    (v_owner_id, 'sensory_stimulation', 'Sensorial Básico', 'Incluye: Dos señoritas encargadas; Un equipo de sonido 8'' con micrófono; Canta juegos con accesorios (pañuelos de colores, maracas y panderetas, pompones); Manta con pelotas; Medusas de mar; Patos con aros; Recoge pelotas; Baile con burbujas; Canción con títere de mano; Romper la piñata; Cantamos Cumpleaños Feliz. Regalos: 1 Bandeja de cortecía (Orbitz o arroz con accesorios); Bazooka de burbujas; Piso para juegos.', 35900, 90, 1, true),
    (v_owner_id, 'sensory_stimulation', 'Sensorial Burbujas · Paquete 2', 'Incluye: Dos señoritas encargadas; Sonidista coordinador; Un equipo de sonido 8'' con micrófono; Canta juegos con accesorios (pañuelos, pompones, maracas y panderetas); Encapsulador de burbujas; Piscina con pelotas; Manta con pelotas; Medusas de mar; Recoge pelotas; Baile con burbujas; Dos bandejas sensoriales de 30 min (orbitz personalizado, arroz temático, pompones con accesorios); Romper la piñata; Cantamos Cumpleaños Feliz. Regalos: Bazooka de burbujas; Piso para juegos; Túnel Mágico.', 59900, 105, 2, true),
    (v_owner_id, 'sensory_stimulation', 'Sensorial Burbujas · Paquete 3', 'Incluye: Dos señoritas encargadas; Sonidista / Coordinador; Asistente para organizar juegos; Canta juegos con accesorios; Show de burbujas / Encapsulador y pomperos; Piscina con pelotas; Manta con pelotas; Medusas de mar; Canciones con títere de mano; Cuatro bandejas sensoriales (arena mágica, botellas con arroz personalizado, pompones con carritos de excavación, masas moldeables); 4 Atriles con temperas para pintar, incluye mandil; Romper la piñata; Cantamos Cumpleaños Feliz. Regalos: 30 minutos de caritas pintadas; Bazooka de burbujas; Piso para juegos; Túnel Mágico.', 85900, 150, 3, true),
    (v_owner_id, 'sensory_stimulation', 'BurbuPack 1', 'Incluye: Animadora vestida de acorde a la temática; Encapsulador de burbuja; Asistente de sonido / Coordinador; Equipo de sonido 8'' + Micrófono inalámbrico; Juegos divertidos y recreativos (circuitos); Canta juegos con accesorios; Mini hora loca; Rompe la piñata; Happy Birthday. Regalos: Globos pencil; Bola de luz rítmica; Bazooka de burbujas; Bombarda.', 35900, 105, 4, true),
    (v_owner_id, 'sensory_stimulation', 'BurbuPack 2', 'Incluye: Animadora vestida de acorde a la temática; 2 Bailarines temáticos o 1 muñeco temático; Encapsulador de burbuja; Asistente de sonido / Coordinador; Equipo de sonido 8'' + Micrófono inalámbrico; Juegos divertidos y recreativos (circuitos); Canta juegos con accesorios; Mini hora loca; Rompe la piñata; Happy Birthday. Regalos: Globos pencil; Bola de luz rítmica; Bazooka de burbujas; Bombarda.', 49900, 105, 5, true)
  on conflict (owner_id, category, lower(name)) do update
  set description = excluded.description,
      price_cents = excluded.price_cents,
      duration_minutes = excluded.duration_minutes,
      sort_order = excluded.sort_order,
      is_active = true;

  raise notice 'Catálogo final aplicado para owner_id=%', v_owner_id;
end;
$$;
