#!/usr/bin/env node
// Genera public/data/curriculum.json a partir del historial real de Git de los
// tres repositorios del medio. Nada se escribe a mano: cada cifra sale de
// `git log`, y el hash HEAD de cada repo ancla TODO su historial
// (un hash de commit incluye criptograficamente a todos sus ancestros).
//
// Guardalo en public/herramientas/ (dentro del repo de la web) y ejecutalo desde
// la carpeta que contiene los tres repos:
//   cd ElOtroFutbol-WEB && node public/herramientas/generar-curriculum.mjs
// Estructura esperada (carpetas hermanas dentro de ElOtroFutbol-WEB):
//   public/  worker/  worker-secondary/

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const RAIZ = process.cwd(); // carpeta que contiene public/, worker/ y worker-secondary/
const SALIDA = path.join(RAIZ, 'public', 'data', 'curriculum.json');

const AUTOR = { nombre: 'Adrià March', github: 'adriamarch' };
const DOMINIO = 'https://elotrofutbol.eu';

const REPOS = [
  { id: 'web',  slug: 'adriamarch/elotro-futbol-public',
    dir: 'public', rol: 'Web pública, panel de administración y automatizaciones' },
  { id: 'api',  slug: 'adriamarch/elotro-futbol-api',
    dir: 'worker', rol: 'API principal (Cloudflare Worker + D1)' },
  { id: 'api2', slug: 'adriamarch/elotro-futbol-api-2',
    dir: 'worker-secondary', rol: 'API secundaria de respaldo (failover)' },
];

const git = (dir, ...args) =>
  execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();

const esBot = (nombre) => /\[bot\]$/i.test(nombre);

// Lenguajes que cuentan como codigo propio (se excluyen librerias y minificados).
const LENGUAJES = {
  JavaScript: ['.js', '.mjs', '.cjs', '.jsx'],
  Python: ['.py'],
  SQL: ['.sql'],
  HTML: ['.html'],
  CSS: ['.css'],
};
const AJENO = /(^|\/)(vendor|node_modules|cache|\.wrangler|__pycache__)\/|\.min\./;

function lineasPorLenguaje(dir, archivos) {
  const out = Object.fromEntries(Object.keys(LENGUAJES).map((l) => [l, 0]));
  for (const f of archivos) {
    if (AJENO.test(f)) continue;
    const ext = path.extname(f).toLowerCase();
    const lang = Object.keys(LENGUAJES).find((l) => LENGUAJES[l].includes(ext));
    if (!lang) continue;
    try { out[lang] += readFileSync(path.join(dir, f), 'utf8').split('\n').length; } catch { /* archivo borrado en disco */ }
  }
  return out;
}

// Racha maxima de dias consecutivos con commits.
function rachaMaxima(diasSet) {
  const dias = [...diasSet].sort().map((d) => Date.parse(d + 'T00:00:00Z') / 86400000);
  let max = 0, actual = 0;
  dias.forEach((d, i) => { actual = i && d - dias[i - 1] === 1 ? actual + 1 : 1; max = Math.max(max, actual); });
  return max;
}

// Semana ISO aproximada (lunes) para contar semanas con actividad.
const semana = (iso) => {
  const d = new Date(iso.slice(0, 10) + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

function analizar(repo) {
  const dir = path.join(RAIZ, repo.dir);
  if (!existsSync(path.join(dir, '.git'))) {
    throw new Error(`No encuentro el repositorio Git en ${dir}`);
  }
  // hash | fecha ISO | nombre del autor  (no se publican correos)
  const lineas = git(dir, 'log', '--format=%H|%aI|%an').split('\n').filter(Boolean);
  const commits = lineas.map((l) => {
    const [hash, fecha, autor] = l.split('|');
    return { hash, fecha, autor };
  });
  const humanos = commits.filter((c) => !esBot(c.autor));
  const meses = {};
  const dias = new Set();
  for (const c of humanos) {
    meses[c.fecha.slice(0, 7)] = (meses[c.fecha.slice(0, 7)] || 0) + 1;
    dias.add(c.fecha.slice(0, 10));
  }
  const ordenados = [...humanos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  // Solo codigo propio: se descartan librerias, minificados y cachés aunque esten subidos a Git.
  const archivos = git(dir, 'ls-files').split('\n').filter((f) => f && !AJENO.test(f));
  return {
    id: repo.id,
    slug: repo.slug,
    url: `https://github.com/${repo.slug}`,
    rol: repo.rol,
    commitsTotales: commits.length,
    commitsHumanos: humanos.length,
    commitsBot: commits.length - humanos.length,
    primerCommit: { hash: ordenados[0].hash, fecha: ordenados[0].fecha },
    ultimoCommit: { hash: ordenados.at(-1).hash, fecha: ordenados.at(-1).fecha },
    head: git(dir, 'rev-parse', 'HEAD'),
    diasActivos: dias.size,
    dias: [...dias].sort(),
    archivos: archivos.length,
    // Solo cuenta lo que esta versionado en Git (lo que cualquiera puede ver).
    contenido: {
      workflows: archivos.filter((f) => /^\.github\/workflows\/.*\.ya?ml$/.test(f)).length,
      tests: archivos.filter((f) => /(^|\/)(tests?|__tests__)\/|\.test\.|(^|\/)test_/i.test(f)).length,
      paginasHtml: archivos.filter((f) => /^[^/]+\.html$/.test(f)).length,
      archivosSql: archivos.filter((f) => f.endsWith('.sql')).length,
    },
    lineas: lineasPorLenguaje(dir, archivos),
    commitsPorMes: Object.fromEntries(Object.entries(meses).sort()),
  };
}

const repos = REPOS.map(analizar);
const fechas = repos.flatMap((r) => [r.primerCommit.fecha, r.ultimoCommit.fecha]).sort();
const todosDias = new Set(repos.flatMap((r) => r.dias));
const semanas = new Set([...todosDias].map(semana));
const ahora = new Date();
const inicio = new Date(fechas[0]);
const suma = (campo, sub) => repos.reduce((s, r) => s + (sub ? r[campo][sub] : r[campo]), 0);
const lineas = Object.fromEntries(Object.keys(LENGUAJES).map((l) => [l, repos.reduce((s, r) => s + r.lineas[l], 0)]));

// Los dias concretos ya estan resumidos; no hace falta publicarlos uno a uno.
repos.forEach((r) => delete r.dias);

const datos = {
  generado: ahora.toISOString().slice(0, 10),
  autor: AUTOR,
  dominio: DOMINIO,
  vinculos: {
    github: `https://github.com/${AUTOR.github}`,
    curriculum: `${DOMINIO}/curriculum`,
    identidad: `${DOMINIO}/.well-known/autor.json`,
    datos: `${DOMINIO}/data/curriculum.json`,
  },
  repos,
  totales: {
    commitsHumanos: suma('commitsHumanos'),
    primerCommit: fechas[0],
    ultimoCommit: fechas.at(-1),
    diasDesdePrimerCommit: Math.floor((ahora - inicio) / 86400000),
    diasActivos: todosDias.size,
    semanasActivas: semanas.size,
    rachaMaximaDias: rachaMaxima(todosDias),
    workflows: suma('contenido', 'workflows'),
    tests: suma('contenido', 'tests'),
    paginasHtml: suma('contenido', 'paginasHtml'),
    archivosSql: suma('contenido', 'archivosSql'),
    archivosVersionados: suma('archivos'),
    lineas,
    lineasTotales: Object.values(lineas).reduce((s, n) => s + n, 0),
  },
};

// El hash cubre exactamente el texto de `datos`; la página lo recalcula en el
// navegador y lo compara, así cualquier retoque manual se detecta.
const sha256 = createHash('sha256').update(JSON.stringify(datos), 'utf8').digest('hex');

mkdirSync(path.dirname(SALIDA), { recursive: true });
writeFileSync(SALIDA, JSON.stringify({ datos, sha256 }, null, 2) + '\n');
console.log(`OK -> ${path.relative(RAIZ, SALIDA)}  (${datos.totales.commitsHumanos} commits, sha256 ${sha256.slice(0, 12)}…)`);
