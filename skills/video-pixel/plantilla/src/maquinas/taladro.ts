// Taladro inalámbrico (WORKSHOP, refs 01–10 del kit): carcasa amarilla, motor de imanes rojos/azules y
// bobinas de cobre, tren planetario, embrague estriado, batería y gatillo. Todo procedural en three.js.
// La cinemática es verdadera: motor a 15.360 RPM, salida ~9 rev/s; todo múltiplo entero de la frecuencia
// base para que el loop cierre sin salto (periodo = 1 rev de salida).
import * as THREE from "three";
import { MATERIAL as M } from "../tema";
import { caja, cilindro, toro, plano, engranaje, pieza, texturaTexto, type OpcionesPieza } from "../mundo/mallas";
import type { Maquina, PoseCam, EstadoMaquina } from "./tipos";

const OMEGA = (548 / 60) * Math.PI * 2; // velocidad angular de salida (rad por segundo de máquina)
const R_MOTOR = OMEGA * 28; // 15.360 RPM ≈ 256 rev/s

interface Ref {
  grupo: THREE.Group;
  [k: string]: THREE.Object3D;
}

export function crearTaladro(): Maquina {
  const raiz = new THREE.Group();
  raiz.name = "taladro";
  const partes = new Map<string, THREE.Object3D>();
  const registrar = (nombre: string, o: THREE.Object3D) => {
    o.name = nombre;
    partes.set(nombre, o);
    return o;
  };

  // ---------- Carcasa (se vuelve vidrio en rayos X) ----------
  const matVidrio = new THREE.MeshBasicMaterial({ color: "#9fd0e8", transparent: true, opacity: 0, depthWrite: false });
  const cascarones: THREE.Mesh[] = [];
  const carcasa = (geo: THREE.BufferGeometry, o: OpcionesPieza & { color?: string | number } = {}) => {
    const g = pieza(geo, o.color ?? M.amarillo, { contorno: 0.04, ...o });
    // la malla interior comparte el vidrio; el contorno se queda oscuro
    const malla = g.getObjectByName("malla") as THREE.Mesh;
    malla.material = matVidrio;
    cascarones.push(malla);
    raiz.add(g);
    return g;
  };

  // cuerpo del motor (eje Z)
  carcasa(new THREE.CylinderGeometry(0.55, 0.55, 1.7, 18), { pos: [0, 0.55, -0.15], rot: [Math.PI / 2, 0, 0], color: M.amarillo });
  carcasa(new THREE.CylinderGeometry(0.5, 0.56, 0.35, 18), { pos: [0, 0.55, -1.05], rot: [Math.PI / 2, 0, 0], color: M.amarillo });
  // mango
  carcasa(new THREE.BoxGeometry(0.55, 1.5, 0.6), { pos: [0, -0.35, -0.45], rot: [0.18, 0, 0], color: M.amarillo });
  carcasa(new THREE.BoxGeometry(0.6, 0.35, 0.7), { pos: [0, -1.05, -0.3], color: M.oscuro });
  // batería
  carcasa(new THREE.BoxGeometry(0.95, 0.7, 0.55), { pos: [0, -1.35, -0.35], color: M.negro });
  carcasa(new THREE.BoxGeometry(0.98, 0.12, 0.58), { pos: [0, -1.02, -0.35], color: M.amarillo });
  // gatillo
  carcasa(new THREE.BoxGeometry(0.16, 0.4, 0.3), { pos: [0.32, 0.15, 0.15], rot: [0, 0, -0.2], color: M.rojo });
  // portabrocas (carcasa delantera)
  carcasa(new THREE.CylinderGeometry(0.3, 0.38, 0.5, 14), { pos: [0, 0.55, 0.75], rot: [Math.PI / 2, 0, 0], color: M.aceroOsc });
  // broca (no es carcasa: siempre visible)
  const broca = registrar("broca", caja(0.07, 0.16, 0.9, M.cromo, { pos: [0, 0.55, 1.75], contorno: 0.015 }));
  raiz.add(broca);
  const punta = registrar("punta", caja(0.05, 0.05, 0.35, M.acero, { pos: [0, 0.55, 2.3], contorno: 0.01 }));
  raiz.add(punta);

  // ---------- Interior (siempre modelado; se ve cuando la carcasa es vidrio) ----------
  const interno = new THREE.Group();
  interno.name = "interno";
  raiz.add(interno);
  const poner = (o: THREE.Object3D, nombre: string, padre: THREE.Object3D = interno) => {
    registrar(nombre, o);
    padre.add(o);
    return o;
  };

  // eje del motor + rotor (bobinas de cobre) + conmutador
  poner(cilindro(0.07, 0.07, 1.9, M.cromo, { pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0], contorno: 0.02 }), "ejeMotor");
  const rotor = poner(new THREE.Group(), "rotor");
  for (let i = 0; i < 5; i++) {
    const bob = new THREE.Group();
    const t = toro(0.24, 0.055, i % 2 ? M.cobre : M.cobreClaro, { contorno: 0.015 });
    t.rotation.x = Math.PI / 2;
    bob.add(t);
    bob.position.z = -0.55 + i * 0.28;
    rotor.add(bob);
  }
  const conmutador = poner(cilindro(0.12, 0.12, 0.22, M.cobre, { pos: [0, 0, 0.62], rot: [Math.PI / 2, 0, 0], contorno: 0.02 }), "conmutador");

  // imanes: dos medias carcasa N (rojo) y S (azul) alrededor del rotor, estáticos
  const magN = poner(caja(0.5, 0.7, 0.16, M.rojoFuerte, { pos: [0.32, 0, -0.1], contorno: 0.03 }), "magN");
  const magS = poner(caja(0.5, 0.7, 0.16, M.azul, { pos: [-0.32, 0, -0.1], contorno: 0.03 }), "magS");
  const letreroN = plano(0.3, 0.3, "#ffffff", { pos: [0.32, 0.42, -0.02] });
  (letreroN.children[0] as THREE.Mesh).material = new THREE.MeshBasicMaterial({ map: texturaTexto("N", "#c45244", "#fef5dd") });
  interno.add(letreroN);
  const letreroS = plano(0.3, 0.3, "#ffffff", { pos: [-0.32, 0.42, -0.02] });
  (letreroS.children[0] as THREE.Mesh).material = new THREE.MeshBasicMaterial({ map: texturaTexto("S", "#5688b3", "#fef5dd") });
  interno.add(letreroS);

  // tren planetario en z≈0.85 (plano XY, eje Z)
  const tren = poner(new THREE.Group(), "tren");
  tren.position.set(0, 0, 0.85);
  const sol = engranaje(0.14, 8, 0.1, M.amarillo, { contorno: 0.02 });
  tren.add(sol);
  registrar("engranajeSol", sol);
  const planetas: THREE.Object3D[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const portador = new THREE.Group();
    portador.rotation.z = a;
    const p = engranaje(0.13, 8, 0.1, M.acero, { pos: [0.27, 0, 0], contorno: 0.02 });
    portador.add(p);
    tren.add(portador);
    planetas.push(portador);
  }
  const corona = engranaje(0.44, 16, 0.09, M.amarillo, { contorno: 0.02 });
  tren.add(corona);
  registrar("corona", corona);

  // embrague: anillo estriado que gira con la salida + marcas de fuerza
  const embrague = poner(new THREE.Group(), "embrague");
  embrague.position.set(0, 0, 1.0);
  const aro = toro(0.3, 0.07, M.rojo, { contorno: 0.02 });
  aro.rotation.x = Math.PI / 2;
  embrague.add(aro);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const marca = caja(0.04, 0.1, 0.04, i % 3 === 0 ? M.crema : M.amarillo, { pos: [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], contorno: 0 });
    embrague.add(marca);
  }
  const ejeSalida = poner(cilindro(0.05, 0.05, 1.3, M.cromo, { pos: [0, 0, 1.5], rot: [Math.PI / 2, 0, 0], contorno: 0.015 }), "ejeSalida");
  const portabrocasInt = poner(cilindro(0.16, 0.2, 0.4, M.aceroOsc, { pos: [0, 0, 1.15], rot: [Math.PI / 2, 0, 0], contorno: 0.02 }), "portabrocasInt");

  // batería interna (celdas) + chip + contactos
  const bateriaInt = poner(caja(0.7, 0.5, 0.4, M.verde, { pos: [0, -1.35, -0.35], contorno: 0.03 }), "bateriaInt");
  for (let i = 0; i < 3; i++) {
    const celda = caja(0.16, 0.4, 0.42, i === 1 ? M.cobreClaro : M.verde, { pos: [-0.2 + i * 0.2, -1.35, -0.35], contorno: 0.015 });
    interno.add(celda);
  }
  const chip = poner(caja(0.3, 0.2, 0.06, M.negro, { pos: [0.1, -1.1, -0.1], contorno: 0.015 }), "chip");
  for (let i = 0; i < 4; i++) {
    const pata = caja(0.03, 0.03, 0.05, M.cromo, { pos: [0.02 + i * 0.06, -1.18, -0.06], contorno: 0 });
    interno.add(pata);
  }

  // chispas en la broca cuando patina el embrague
  const chispas = new THREE.Points(
    (() => {
      const n = 24;
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        pos[i * 3] = Math.cos(a) * 0.12;
        pos[i * 3 + 1] = Math.sin(a) * 0.12;
        pos[i * 3 + 2] = 2.35;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      return geo;
    })(),
    new THREE.PointsMaterial({ color: "#ff8c42", size: 0.05 }),
  );
  chispas.position.set(0, 0.55, 0);
  chispas.name = "chispas";
  registrar("chispas", chispas);
  raiz.add(chispas);

  // speed smear del broca a velocidad real: disco dithered que pulsa
  const smear = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 12),
    new THREE.MeshBasicMaterial({ color: "#fcdb61", transparent: true, opacity: 0, depthWrite: false }),
  );
  smear.position.set(0, 0.55, 1.9);
  smear.name = "smear";
  registrar("smear", smear);
  raiz.add(smear);

  // anclas para las etiquetas
  const ancla = (nombre: string, pos: [number, number, number], padre: THREE.Object3D = raiz) => {
    const o = new THREE.Object3D();
    o.position.set(...pos);
    o.name = `ancla_${nombre}`;
    padre.add(o);
    return o;
  };
  const anclas: Record<string, THREE.Object3D> = {
    motor: ancla("motor", [0, 0.55, -0.15]),
    bobina: ancla("bobina", [0, 0.8, 0.1]),
    magN: ancla("magN", [0.35, 0.9, -0.1]),
    magS: ancla("magS", [-0.35, 0.9, -0.1]),
    engranajeSol: ancla("engranajeSol", [0, 0.55, 0.85], tren),
    planetas: ancla("planetas", [0.3, 0.85, 0.85], tren),
    embrague: ancla("embrague", [0, 0.55, 1.0]),
    portabrocas: ancla("portabrocas", [0, 0.55, 1.4]),
    broca: ancla("broca", [0, 0.55, 2.2]),
    bateria: ancla("bateria", [0, -1.35, -0.35]),
    gatillo: ancla("gatillo", [0.32, 0.15, 0.15]),
    chip: ancla("chip", [0.1, -1.1, -0.1]),
  };

  // ---------- animación ----------
  let vidrioActual = 0;
  const animar = (mt: number, est: EstadoMaquina) => {
    vidrioActual += (est.vidrio - vidrioActual) * 0.18;
    matVidrio.opacity = vidrioActual * 0.32;
    interno.visible = vidrioActual > 0.03;

    const wOut = OMEGA; // rad de máquina por segundo de máquina
    rotor.rotation.z = mt * R_MOTOR; // múltiplos enteros de OMEGA: el loop cierra sin salto (periodo)
    conmutador.rotation.z = mt * R_MOTOR;
    sol.rotation.z = -mt * R_MOTOR * 0.5;
    for (let i = 0; i < planetas.length; i++) {
      planetas[i].rotation.z = mt * wOut * 6 + (i * Math.PI * 2) / 3;
    }
    corona.rotation.z = -mt * wOut;
    embrague.rotation.z = mt * wOut;
    ejeSalida.rotation.z = mt * wOut;
    portabrocasInt.rotation.z = mt * wOut;
    broca.rotation.z = mt * wOut * 3; // la broca gira con la salida (más rápido que el eje por el portabrocas)
    punta.rotation.z = mt * wOut * 3;

    // explosión del tren en el capítulo 2
    let exp = 0;
    if (est.seccion === "capitulo" && est.capitulo === 2) exp = Math.min(1, est.avance * 5);
    else if (est.seccion === "juntos") exp = Math.min(1, est.avance * 4) * 0.7;
    tren.position.z = 0.85 + exp * 0.9;
    corona.position.z = exp * 0.5;
    embrague.position.z = 1.0 + exp * 0.8;
    ejeSalida.position.z = 1.5 + exp * 1.1;
    portabrocasInt.position.z = 1.15 + exp * 0.9;

    // chispas al pagar (el embrague patina)
    const ch = (chispas.material as THREE.PointsMaterial);
    const enPago = est.seccion === "pago" || est.seccion === "rampa";
    ch.opacity = enPago ? 0.4 + 0.6 * Math.abs(Math.sin(mt * 30)) : 0;
    chispas.rotation.z = mt * wOut;
    chispas.visible = ch.opacity > 0.01;

    // smear del broca con la velocidad real
    const sm = smear.material as THREE.MeshBasicMaterial;
    sm.opacity = est.blur * (0.25 + 0.2 * Math.abs(Math.sin(mt * 40)));
    smear.visible = sm.opacity > 0.02;
    smear.scale.setScalar(1 + est.blur * 0.4 * Math.sin(mt * 30));
  };

  return {
    id: "taladro",
    nombre: "DRILL",
    statEtiqueta: "MOTOR RPM",
    statValor: "15,360",
    lentoMax: 128,
    periodo: (Math.PI * 2) / OMEGA,
    construir(padre) {
      padre.add(raiz);
    },
    animar,
    anclas: () => anclas,
    poses(): Record<string, PoseCam> {
      const base: Record<string, PoseCam> = {
        gancho: { pos: [2.8, 1.5, 3.6], look: [0, 0.1, 0.4], fov: 42 },
        buzo: { pos: [2.0, 1.1, 2.6], look: [0, 0.4, 0.2], fov: 40 },
        capitulo: { pos: [1.3, 0.9, 2.1], look: [0, 0.55, 0.2], fov: 38 },
        juntos: { pos: [3.4, 1.7, 4.4], look: [0, 0.1, 0.4], fov: 44 },
        pago: { pos: [0.7, 0.8, 1.8], look: [0, 0.6, 1.1], fov: 34 },
        rampa: { pos: [1.6, 1.0, 2.4], look: [0, 0.5, 0.6], fov: 40 },
        real: { pos: [2.0, 1.3, 2.8], look: [0, 0.4, 0.5], fov: 40 },
        stat: { pos: [3.6, 1.9, 4.8], look: [0, 0.2, 0.3], fov: 46 },
        loop: { pos: [2.8, 1.5, 3.6], look: [0, 0.1, 0.4], fov: 42 },
      };
      return base;
    },
  };
}
