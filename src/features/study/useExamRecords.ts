import { useEffect, useState } from 'react';
import { EXAM_RECORDS_CHANGE, EXAM_RECORDS_KEY, readExamRecords } from './exam-records.storage';

export function useExamRecords() {
  const [state, setState] = useState(readExamRecords);
  useEffect(() => {
    const refresh = () => setState(readExamRecords());
    const onStorage = (event: StorageEvent) => { if (event.key === EXAM_RECORDS_KEY || event.key === null) refresh(); };
    window.addEventListener(EXAM_RECORDS_CHANGE, refresh); window.addEventListener('storage', onStorage); window.addEventListener('focus', refresh);
    refresh();
    return () => { window.removeEventListener(EXAM_RECORDS_CHANGE, refresh); window.removeEventListener('storage', onStorage); window.removeEventListener('focus', refresh); };
  }, []);
  return state;
}
