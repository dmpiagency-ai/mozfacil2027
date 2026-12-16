import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  buildDeterministicCustomBairroId,
  type CustomBairroEntry,
  normalizeSearchText,
} from '../utils/standardizedSearchLogic';

const CUSTOM_BAIRROS_COLLECTION = 'custom_bairros';
let cachedBairros: CustomBairroEntry[] | null = null;
let bairrosFetchPromise: Promise<CustomBairroEntry[]> | null = null;

async function loadCustomBairrosCached(): Promise<CustomBairroEntry[]> {
  if (cachedBairros) return cachedBairros;
  if (!bairrosFetchPromise) {
    const q = query(collection(db, CUSTOM_BAIRROS_COLLECTION), limit(150));
    bairrosFetchPromise = getDocs(q)
      .then((snap) => {
        const list: CustomBairroEntry[] = [];
        snap.forEach((docSnap) => {
          const raw = docSnap.data() as Partial<CustomBairroEntry>;
          if (!raw.name || !raw.province || !raw.district) return;
          list.push({
            id: String(raw.id || docSnap.id),
            province: String(raw.province),
            district: String(raw.district),
            name: String(raw.name),
            normalizedName: String(
              raw.normalizedName || normalizeSearchText(raw.name)
            ),
            createdByUid: raw.createdByUid ? String(raw.createdByUid) : undefined,
            createdAtIso: String(raw.createdAtIso || new Date().toISOString()),
          });
        });
        cachedBairros = list;
        return list;
      })
      .catch(() => [])
      .finally(() => {
        bairrosFetchPromise = null;
      });
  }
  return bairrosFetchPromise;
}

export function subscribeCustomBairros(
  onData: (bairros: CustomBairroEntry[]) => void
): () => void {
  let active = true;
  void loadCustomBairrosCached().then((list) => {
    if (active && list.length > 0) {
      onData(list);
    }
  });
  return () => {
    active = false;
  };
}

export async function saveCustomBairroInDb(params: {
  province: string;
  district: string;
  name: string;
  createdByUid?: string | null;
}): Promise<{
  ok: boolean;
  bairro?: CustomBairroEntry;
  errorMessage?: string;
}> {
  const cleanProv = String(params.province || '').trim().slice(0, 80);
  const cleanDist = String(params.district || '').trim().slice(0, 80);
  const cleanName = String(params.name || '').trim().slice(0, 100);

  if (!cleanProv || !cleanDist) {
    return {
      ok: false,
      errorMessage: 'Seleccione primeiro a Província e o Distrito/Município.',
    };
  }
  if (cleanName.length < 2) {
    return {
      ok: false,
      errorMessage: 'Introduza o nome do bairro (mínimo 2 caracteres).',
    };
  }

  const uid = auth.currentUser?.uid || params.createdByUid || '';
  if (!uid) {
    return {
      ok: false,
      errorMessage:
        'Inicie sessão para guardar um novo bairro de forma permanente.',
    };
  }

  const id = buildDeterministicCustomBairroId(cleanProv, cleanDist, cleanName);
  const entry: CustomBairroEntry = {
    id,
    province: cleanProv,
    district: cleanDist,
    name: cleanName,
    normalizedName: normalizeSearchText(cleanName),
    createdByUid: uid,
    createdAtIso: new Date().toISOString(),
  };

  try {
    await setDoc(
      doc(db, CUSTOM_BAIRROS_COLLECTION, id),
      {
        ...entry,
        createdAt: serverTimestamp(),
      },
      { merge: true }
    );
    cachedBairros = cachedBairros
      ? [...cachedBairros.filter((b) => b.id !== entry.id), entry]
      : [entry];
    return { ok: true, bairro: entry };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Não foi possível guardar o bairro na base de dados.',
    };
  }
}
