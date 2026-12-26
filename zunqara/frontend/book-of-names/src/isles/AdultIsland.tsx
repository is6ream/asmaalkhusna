import './isles.css';
import './voyage.css';
import './family.css';
import { useState } from 'react';
import { AdultEstate } from './Estate';
import { Diary } from './Diary';
import type { Api } from '../api';

export default function AdultIsland({
  api,
  parentName,
  back,
  entry,
  firstLesson,
  manage,
}: {
  api: Api;
  parentName: string;
  back: () => void;
  entry: 'home' | 'diary';
  manage: () => void;
  firstLesson?: () => void;
}) {
  const [id, visit] = useState('');
  return id || entry === 'diary' ? (
    <Diary
      api={api}
      parentName={parentName}
      back={id ? () => visit('') : back}
      manage={manage}
      invited={id}
    />
  ) : (
    <AdultEstate api={api} back={back} visit={visit} firstLesson={firstLesson} />
  );
}
