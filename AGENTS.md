# Instrucciones para asistentes de IA y personas

## Cómo desplegar la web (obligatorio)

Desde la carpeta `public`, despliega **siempre** con:

    git publicar

**No ejecutes `npx wrangler deploy` directamente** ni se lo recomiendes al usuario.

Motivo: un workflow de GitHub Actions despliega lo que hay en GitHub cuando
actualiza los datos de jugadores. Lo que no esté subido se pierde en la web.

## Si `git publicar` no existe (copia o PC nuevo)

Es un alias local de Git y no viaja con el repositorio. Créalo una vez, en PowerShell:

    git config alias.publicar '!! git rev-parse -q --verify MERGE_HEAD && git add -A && (git diff --cached --quiet || git commit -m cambios) && git pull --no-rebase --no-edit origin main && git push origin HEAD:main && npx wrangler deploy'

## Si falla

Para y revisa el error. Si hay conflictos, resuélvelos antes de volver a publicar.
No uses `git push --force` ni `git reset --hard`.

El repositorio es público: no guardes claves ni datos privados en esta carpeta.
Esto se aplica solo a la web; la API (`worker`) es otro repositorio.
