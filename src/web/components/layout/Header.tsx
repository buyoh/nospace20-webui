import React from 'react';
import type { Flavor } from '../../stores/flavorAtom';
import { getNospaceVersion, getWebuiVersion } from '../../libs/env';
import './styles/Header.scss';

/** Header の Props */
export interface HeaderProps {
  /** 選択中の実行フレーバー */
  flavor: Flavor;
  /** 選択できる実行フレーバー（1 つだけなら切替を表示しない） */
  availableFlavors: readonly Flavor[];
  onFlavorChange: (flavor: Flavor) => void;
}

/**
 * アプリケーションヘッダー。タイトル、バージョン情報、実行フレーバーの表示・切替を提供する。
 * バージョンはビルド時に決まる値のため、コンポーネント内で読み取る。
 */
export const Header: React.FC<HeaderProps> = ({
  flavor,
  availableFlavors,
  onFlavorChange,
}) => {
  const canSwitch = availableFlavors.length > 1;

  const nospaceVersion = getNospaceVersion();
  const webuiVersion = getWebuiVersion();

  return (
    <header className="header">
      <div className="header-title">
        <h1>
          <a href="https://github.com/buyoh/nospace20/">nospace Web IDE</a>
        </h1>
        <div className="header-versions">
          {nospaceVersion && (
            <span className="version-badge" data-testid="nospace-version">
              wasm: v{nospaceVersion}
            </span>
          )}
          {webuiVersion && (
            <span className="version-badge" data-testid="webui-version">
              webui: {webuiVersion}
            </span>
          )}
        </div>
      </div>
      <div className="header-flavor">
        {canSwitch ? (
          <select
            className="header-flavor-select"
            value={flavor}
            onChange={(e) => onFlavorChange(e.target.value as Flavor)}
            aria-label="Execution flavor"
          >
            {availableFlavors.map((f) => (
              <option key={f} value={f}>
                {f.toUpperCase()}
              </option>
            ))}
          </select>
        ) : (
          <span className="header-flavor-badge" data-testid="flavor-badge">
            {flavor.toUpperCase()}
          </span>
        )}
      </div>
    </header>
  );
};
