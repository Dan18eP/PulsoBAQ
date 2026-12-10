# Pulido del rol de Gestión del Riesgo

- Responsable `ddamago0`
- Rama `fix/web-gestion-rol-navbar-pulido`
- Fecha 2026-12-10
- Encargo de evaluación de Gestión, Mapa y Vigías registrado en la sesión de trabajo

## Alcance

- Se resolvió la integración de `origin/develop` con el PR #76. El merge quedó pendiente de commit y se preservaron el navbar y la vista aprobada de Zonas y Barrios.
- El mapa operativo comparte la geometría oficial entre `/mapa` y `/gestion`. El conjunto contiene 14 zonas y 910 predios. El HUD distingue las 160 personas en riesgo crítico de las 66 personas vulnerables dentro de ese grupo.
- Gestión conserva la tabla paginada, la explicación por predio, el exportador CSV y los escenarios de simulación. El plan reúne las 14 zonas en un acordeón compacto y abre las tres prioritarias inicialmente.
- Se corrigieron las bandejas de Vigías aplicando al PostgreSQL local las cuatro tablas del esquema Drizzle existentes. No se crearon solicitudes ni reportes de demostración en la base de uso. Las bandejas presentan estados vacíos o de reintento según la respuesta real de la API.

## Pruebas

- `pnpm --filter @pulsobq/web build` compiló sin errores.
- Suite web con `node --import tsx --test --test-isolation=none ../web/tests/*.test.ts` desde `apps/api`. 44 pruebas aprobadas.
- Suite API con `node --import tsx --test --test-isolation=none tests/*.test.ts` desde `apps/api`. 46 pruebas aprobadas en la corrida general y una prueba optativa de Vigías aprobada aparte contra un esquema PostgreSQL aislado.
- Ambas bandejas de Vigías respondieron HTTP 200 con una sesión real de gestor.
