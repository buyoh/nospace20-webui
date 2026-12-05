import React from 'react';
import { useAtom, useAtomValue } from 'jotai';
import { flavorAtom, availableFlavorsAtom } from '../stores/flavorAtom';
import { Header } from '../components/layout/Header';

/** ヘッダーに実行フレーバーの状態（atom）を結び付けるコンテナ */
export const HeaderContainer: React.FC = () => {
  const [flavor, setFlavor] = useAtom(flavorAtom);
  const availableFlavors = useAtomValue(availableFlavorsAtom);

  return (
    <Header
      flavor={flavor}
      availableFlavors={availableFlavors}
      onFlavorChange={setFlavor}
    />
  );
};
