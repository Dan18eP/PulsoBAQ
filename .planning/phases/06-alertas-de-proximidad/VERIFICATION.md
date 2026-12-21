# Verificación fase 06

Requisitos: ALE-01,ALE-02,ALE-03,ALE-04,ALE-05.

Pruebas puras dentro/fuera/ambiguo/vencido. PostgreSQL confirma permisos, pendiente bloqueado, publicación concurrente, resolución, caducidad y proyección privada. Chrome verificó consentimiento, zona, GPS, retirada de feed y cancelación tras revocar.

**Resultado y límites:** Aprobado backend y lógica. Chrome aprobó los casos citados antes de detenerse en Campo. Pendiente formulario del gestor en navegador y QA final escritorio. Canal implementado: in-app con app abierta. No se promete push, SMS nuevo ni entrega confirmada.

Las pruebas de PostgreSQL utilizaron sólo contenedor pulso-operational-qa, bases operational_qa y vigia_qa. No certifica el despliegue vigente.
