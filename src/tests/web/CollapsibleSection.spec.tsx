import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { CollapsibleSection } from '../../web/components/common/CollapsibleSection';
import '@testing-library/jest-dom';

const toggleButton = () => screen.getByRole('button', { name: /タイトル/ });

describe('CollapsibleSection', () => {
  describe('非制御モード（collapsed / onToggleCollapse 未指定）', () => {
    it('クリックのたびに折りたたみと展開を切り替える', () => {
      render(
        <CollapsibleSection title="タイトル">
          <div>本体</div>
        </CollapsibleSection>
      );

      fireEvent.click(toggleButton());
      expect(screen.queryByText('本体')).not.toBeInTheDocument();
      fireEvent.click(toggleButton());
      expect(screen.getByText('本体')).toBeInTheDocument();
    });

    it('defaultCollapsed=true で初期折りたたみ状態になる', () => {
      render(
        <CollapsibleSection title="タイトル" defaultCollapsed>
          <div>本体</div>
        </CollapsibleSection>
      );
      expect(screen.queryByText('本体')).not.toBeInTheDocument();
    });
  });

  describe('制御モード（collapsed / onToggleCollapse 指定）', () => {
    it('クリックしても自身では状態を変えず、onToggleCollapse を呼ぶ', () => {
      const onToggle = jest.fn();
      render(
        <CollapsibleSection
          title="タイトル"
          collapsed={true}
          onToggleCollapse={onToggle}
        >
          <div>本体</div>
        </CollapsibleSection>
      );

      fireEvent.click(toggleButton());
      expect(onToggle).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('本体')).not.toBeInTheDocument();
    });
  });
});
