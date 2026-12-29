import data from '../data/planogram.json';
import { useState } from 'react';

const SHELVES = ['300ml', '440ml', '1L', '1.5L', '2L'];
const COLORS: Record<string, string> = {
  'F1': '#E4002B', 'F2': '#FF6B00', 'F3': '#7A1FA2',
  'F4': '#004B93', 'F5': '#00796B', 'F6': '#111111',
  'F7': '#C62828', 'F8': '#0288D1'
};

type Placement = { shelf: string; position: number; sku: string };

export default function PlanogramGrid() {
  const [planogram, setPlanogram] = useState(data);

  const handlePlacementChange = (
    fridgeId: string,
    shelf: string,
    position: number,
    checked: boolean
  ) => {
    setPlanogram(prev => {
      const fridges = prev.fridges.map(fridge => {
        if (fridge.fridge_id !== fridgeId) return fridge;
        const placements = fridge.placements.map(p => {
          if (p.shelf === shelf && p.position === position) {
            return { ...p, sku: checked ? p.sku : '' };
          }
          return p;
        });
        return { ...fridge, placements };
      });
      return { ...prev, fridges };
    });
  };

  return (
    <div className="planogram-grid">
      {planogram.fridges.map((fridge: any) => (
        <div key={fridge.fridge_id} className="fridge-card">
          <div className="fridge-header" style={{ background: COLORS[fridge.fridge_id] }}>
            {fridge.fridge_id} - {fridge.category}
          </div>
          <div className="fridge-body">
            <div className="pos-labels">
              <span></span><span>P1</span><span>P2</span><span>P3</span><span>P4</span>
            </div>
            {SHELVES.map(shelf => (
              <div key={shelf} className="shelf-row">
                <span className="shelf-label">{shelf}</span>
                {[1, 2, 3, 4].map(pos => {
                  const item = (fridge.placements as Placement[]).find(
                    p => p.shelf === shelf && p.position === pos
                  );
                  const isChecked = !!item;
                  return (
                    <label
                      key={pos}
                      className={isChecked ? 'cell' : 'cell empty'}
                      onClick={() =>
                        handlePlacementChange(fridge.fridge_id, shelf, pos, !isChecked)
                      }
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handlePlacementChange(fridge.fridge_id, shelf, pos, !isChecked)}
                        style={{ display: 'none' }}
                      />
                      <span>{item ? item.sku : '—'}</span>
                    </label>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}