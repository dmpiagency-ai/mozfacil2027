import {
  collection,
  doc,
  limit,
  onSnapshot,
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

export function subscribeCustomBairros(
  onData: (bairros: CustomBairroEntry[]) => void
): () => void {
  const q = query(collection(db, CUSTOM_BAIRROS_COLLECTION), limit(300));
  return onSnapshot(
    q,
    (snap) => {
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
      onData(list);
    },
    () => {
      // Fail gracefully if offline or rules deny unauthenticated cache sync
    }
  );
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
