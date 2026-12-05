export interface ProjectItem {
  id: number;
  title: string;
  address: string;
  district: string;
  lat: string;
  lng: string;
  isOffice?: boolean;
  status?: 'completed' | 'ongoing';
}

export const COMPLETED_PROJECTS_STORAGE_KEY = 'abyapi_completed_projects';
export const DELETED_DEFAULT_PROJECTS_STORAGE_KEY = 'abyapi_completed_projects_deleted_ids';
export const MAX_DEFAULT_PROJECT_ID = 22;

export const INITIAL_PROJECTS: ProjectItem[] = [
  { id: 1, title: "AB-YAPI Merkez Ofis", address: "Kocamustafapaşa Mah. İstanbul", district: "Fatih / İstanbul", lat: "41.004813", lng: "28.933724", isOffice: true },
  { id: 2, title: "Çınar Sokak No: 2", address: "Çınar Sk. No: 2, Cerrahpaşa Mah.", district: "Fatih / İstanbul", lat: "41.004768", lng: "28.933771" },
  { id: 3, title: "Çınar Sokak No: 14", address: "Çınar Sk. No: 14, Cerrahpaşa Mah.", district: "Fatih / İstanbul", lat: "41.005280", lng: "28.933787" },
  { id: 4, title: "Marmara Caddesi No: 64", address: "Marmara Cd. No: 64, Kocamustafapaşa Mah.", district: "Fatih / İstanbul", lat: "41.002360", lng: "28.932800" },
  { id: 5, title: "Demirci Osman Sokak No: 9", address: "Demirci Osman Sk. No: 9, Kocamustafapaşa Mah.", district: "Fatih / İstanbul", lat: "41.002884", lng: "28.932902" },
  { id: 6, title: "Demirci Osman Sokak No: 23", address: "Demirci Osman Sk. No: 23, Kocamustafapaşa Mah.", district: "Fatih / İstanbul", lat: "41.002637", lng: "28.932571" },
  { id: 7, title: "Demirci Osman Sokak No: 25", address: "Demirci Osman Sk. No: 25, Kocamustafapaşa Mah.", district: "Fatih / İstanbul", lat: "41.002561", lng: "28.932514" },
  { id: 8, title: "Demirci Osman Sokak No: 102", address: "Demirci Osman Sk. No: 102, Kocamustafapaşa Mah.", district: "Fatih / İstanbul", lat: "41.000811", lng: "28.929924" },
  { id: 9, title: "Cambaziye Sokak No: 38", address: "Cambaziye Sk. No: 38, Cerrahpaşa Mah.", district: "Fatih / İstanbul", lat: "41.002848", lng: "28.932514" },
  { id: 10, title: "Cambaziye Sokak No: 46", address: "Cambaziye Sk. No: 46, Cerrahpaşa Mah.", district: "Fatih / İstanbul", lat: "41.002655", lng: "28.932836" },
  { id: 11, title: "Tütüncüzade Sokak No: 5", address: "Tütüncüzade Sk. No: 5, Cerrahpaşa Mah.", district: "Fatih / İstanbul", lat: "41.005046", lng: "28.934234" },
  { id: 12, title: "Kürkçübaşı Çeşmesi Sokak No: 42", address: "Kürkçübaşı Çeşmesi Sk. No: 42, Aksaray Mah.", district: "Fatih / İstanbul", lat: "41.005889", lng: "28.943891" },
  { id: 13, title: "Ahmet Hikmet Sokak No: 44", address: "Ahmet Hikmet Sk. No: 44, Haseki Sultan Mah.", district: "Fatih / İstanbul", lat: "41.008826", lng: "28.940347" },
  { id: 14, title: "Mecitbey Sokak No: 23", address: "Mecitbey Sk. No: 23, Seyyid Ömer Mah.", district: "Fatih / İstanbul", lat: "41.009681", lng: "28.929486" },
  { id: 15, title: "Zikirci Sokak No: 18", address: "Zikirci Sk. No: 18, Seyyid Ömer Mah.", district: "Fatih / İstanbul", lat: "41.009722", lng: "28.928867" },
  { id: 16, title: "Hacıhamza Sokak No: 7", address: "Hacıhamza Sk. No: 7, Sümbül Efendi Mah.", district: "Fatih / İstanbul", lat: "41.002207", lng: "28.924524" },
  { id: 17, title: "Silivrikapı Caddesi No: 69", address: "Silivrikapı Cd. No: 69, Silivrikapı Mah.", district: "Fatih / İstanbul", lat: "41.006614", lng: "28.925632" },
  { id: 18, title: "Yağhane Sokak Projesi", address: "Yağhane Sk., Silivrikapı Mah.", district: "Fatih / İstanbul", lat: "41.007388", lng: "28.925359" },
  { id: 19, title: "Yediemirler Sokak Projesi", address: "Yediemirler Sk., Silivrikapı Mah.", district: "Fatih / İstanbul", lat: "41.007206", lng: "28.925713" },
  { id: 20, title: "Sebzeci Sokak No: 20", address: "Sebzeci Sk. No: 20, Cerrahpaşa Mah.", district: "Fatih / İstanbul", lat: "41.004882", lng: "28.930022" },
  { id: 21, title: "Sebzeci Sokak No: 21", address: "Sebzeci Sk. No: 21, Cerrahpaşa Mah.", district: "Fatih / İstanbul", lat: "41.005019", lng: "28.929852" },
  { id: 22, title: "Ali Fakih Sokak No: 56", address: "Ali Fakih Sk. No: 56, Sümbül Efendi Mah.", district: "Fatih / İstanbul", lat: "41.002099", lng: "28.926823" }
];

const getStorage = (storage?: Storage): Storage | null => {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
};

export function readDeletedDefaultProjectIds(storage?: Storage): number[] {
  try {
    const store = getStorage(storage);
    const raw = store?.getItem(DELETED_DEFAULT_PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (id): id is number =>
        typeof id === 'number' &&
        Number.isInteger(id) &&
        id > 1 &&
        id <= MAX_DEFAULT_PROJECT_ID
    );
  } catch {
    return [];
  }
}

export function loadCompletedProjects(storage?: Storage): ProjectItem[] {
  try {
    const store = getStorage(storage);
    const deletedIds = new Set(readDeletedDefaultProjectIds(store ?? undefined));
    const defaults = INITIAL_PROJECTS.filter((p) => p.isOffice || !deletedIds.has(p.id));

    const saved = store?.getItem(COMPLETED_PROJECTS_STORAGE_KEY);
    if (!saved) return defaults;

    const parsedSaved = JSON.parse(saved);
    if (!Array.isArray(parsedSaved)) return defaults;

    const customProjects = parsedSaved.filter(
      (p): p is ProjectItem =>
        Boolean(p) &&
        typeof p === 'object' &&
        typeof (p as ProjectItem).id === 'number' &&
        (p as ProjectItem).id > MAX_DEFAULT_PROJECT_ID &&
        typeof (p as ProjectItem).title === 'string' &&
        typeof (p as ProjectItem).address === 'string'
    );

    return [...defaults, ...customProjects];
  } catch {
    return INITIAL_PROJECTS;
  }
}

export function saveCompletedProjects(
  projects: readonly ProjectItem[],
  deletedDefaultIds?: readonly number[],
  storage?: Storage
): void {
  try {
    const store = getStorage(storage);
    if (!store) return;
    store.setItem(COMPLETED_PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    if (deletedDefaultIds !== undefined) {
      const uniqueDeleted = Array.from(
        new Set(
          deletedDefaultIds.filter(
            (id) => Number.isInteger(id) && id > 1 && id <= MAX_DEFAULT_PROJECT_ID
          )
        )
      );
      store.setItem(DELETED_DEFAULT_PROJECTS_STORAGE_KEY, JSON.stringify(uniqueDeleted));
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function removeCompletedProject(
  currentProjects: readonly ProjectItem[],
  id: number,
  storage?: Storage
): { projects: ProjectItem[]; deletedDefaultIds: number[] } {
  const target = currentProjects.find((p) => p.id === id);
  if (!target || target.isOffice) {
    return {
      projects: [...currentProjects],
      deletedDefaultIds: readDeletedDefaultProjectIds(storage),
    };
  }

  const nextProjects = currentProjects.filter((p) => p.id !== id);
  const existingDeleted = readDeletedDefaultProjectIds(storage);
  const nextDeleted =
    id <= MAX_DEFAULT_PROJECT_ID
      ? Array.from(new Set([...existingDeleted, id]))
      : existingDeleted;

  saveCompletedProjects(nextProjects, nextDeleted, storage);
  return { projects: nextProjects, deletedDefaultIds: nextDeleted };
}

export function restoreDefaultCompletedProjects(
  currentProjects: readonly ProjectItem[],
  storage?: Storage
): ProjectItem[] {
  const customProjects = currentProjects.filter((p) => p.id > MAX_DEFAULT_PROJECT_ID);
  const restored = [...INITIAL_PROJECTS, ...customProjects];
  saveCompletedProjects(restored, [], storage);
  return restored;
}

export function parseSafeCoordinates(raw: string): { lat: string; lng: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(',');
  if (parts.length !== 2) return null;
  const latNum = Number(parts[0].trim());
  const lngNum = Number(parts[1].trim());
  if (
    !Number.isFinite(latNum) ||
    !Number.isFinite(lngNum) ||
    latNum < -90 ||
    latNum > 90 ||
    lngNum < -180 ||
    lngNum > 180
  ) {
    return null;
  }
  return { lat: String(latNum), lng: String(lngNum) };
}

export function buildSafeMapsUrl(project: Pick<ProjectItem, 'lat' | 'lng' | 'address' | 'district' | 'title'>): string {
  const latNum = Number(project.lat);
  const lngNum = Number(project.lng);
  const hasValidCoords =
    project.lat?.trim() !== '' &&
    project.lng?.trim() !== '' &&
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum) &&
    latNum >= -90 &&
    latNum <= 90 &&
    lngNum >= -180 &&
    lngNum <= 180;

  if (hasValidCoords) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latNum},${lngNum}`)}`;
  }

  const fallbackQuery = [project.address, project.district, project.title]
    .map((part) => (part || '').trim())
    .filter(Boolean)
    .join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fallbackQuery || 'İstanbul')}`;
}

export function getCompletedProjectsText(storage?: Storage): string {
  try {
    const list = loadCompletedProjects(storage);
    const completedOnes = list.filter((p) => !p.isOffice && (p.status || 'completed') === 'completed');
    return completedOnes.map((p, idx) => `${idx + 1}. ${p.address}, ${p.district}`).join('\n');
  } catch {
    const fallbackOnes = INITIAL_PROJECTS.filter((p) => !p.isOffice);
    return fallbackOnes.map((p, idx) => `${idx + 1}. ${p.address}, ${p.district}`).join('\n');
  }
}
