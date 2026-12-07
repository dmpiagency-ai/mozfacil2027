import React from 'react';
import { SeatLayoutType } from '../../types/viagens';

interface ViagensSeatMapProps {
  totalSeats: number;
  seatLayout: SeatLayoutType;
  occupiedSeats: number[];
  lockedSeats: number[];
  selectedSeats: number[];
  maxSelectable: number;
  onToggleSeat: (seatNumber: number) => void;
}

export const ViagensSeatMap: React.FC<ViagensSeatMapProps> = ({
  totalSeats,
  seatLayout,
  occupiedSeats,
  lockedSeats,
  selectedSeats,
  maxSelectable,
  onToggleSeat,
}) => {
  const occupiedSet = new Set(occupiedSeats);
  const lockedSet = new Set(lockedSeats);
  const selectedSet = new Set(selectedSeats);

  const seatsPerRow = seatLayout === 'coaster_2_1' ? 3 : seatLayout === 'minibus_3_row' ? 3 : 4;
  const rows: number[][] = [];
  for (let i = 1; i <= totalSeats; i += seatsPerRow) {
    const row: number[] = [];
    for (let j = i; j < i + seatsPerRow && j <= totalSeats; j += 1) {
      row.push(j);
    }
    rows.push(row);
  }

  const renderSeatButton = (seatNum: number) => {
    const isOccupied = occupiedSet.has(seatNum);
    const isLocked = lockedSet.has(seatNum);
    const isSelected = selectedSet.has(seatNum);
    const unavailable = isOccupied || isLocked;
    const limitReached = !isSelected && selectedSeats.length >= maxSelectable;

    return (
      <button
        key={seatNum}
        type="button"
        disabled={unavailable || limitReached}
        onClick={() => onToggleSeat(seatNum)}
        aria-label={`Lugar ${seatNum} ${
          isOccupied ? 'ocupado' : isLocked ? 'reservado temporariamente' : isSelected ? 'selecionado' : 'disponível'
        }`}
        className={`w-11 h-11 rounded-xl text-xs font-extrabold tabular-nums transition-all flex items-center justify-center border ${
          isOccupied
            ? 'bg-slate-200 text-slate-400 border-slate-300 cursor-not-allowed line-through'
            : isLocked
              ? 'bg-amber-100 text-amber-700 border-amber-300 cursor-not-allowed'
              : isSelected
                ? 'bg-[#FF6B00] text-white border-[#E05D00] shadow-sm ring-2 ring-[#FF6B00]/30 cursor-pointer'
                : limitReached
                  ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                  : 'bg-white text-[#0A2F5A] border-[#0A2F5A]/30 hover:border-[#FF6B00] hover:bg-orange-50 cursor-pointer'
        }`}
      >
        {seatNum}
      </button>
    );
  };

  return (
    <div className="space-y-3">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded bg-white border border-[#0A2F5A]/40 inline-block" />
          <span>Disponível</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded bg-[#FF6B00] inline-block" />
          <span>Selecionado</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded bg-amber-100 border border-amber-300 inline-block" />
          <span>Em reserva</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded bg-slate-200 border border-slate-300 inline-block" />
          <span>Ocupado</span>
        </div>
      </div>

      {/* Coach Grid */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 max-w-sm mx-auto">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 text-xs font-bold text-[#0A2F5A]">
          <span className="px-2.5 py-1 rounded-lg bg-[#0A2F5A] text-white">Motorista / Frente</span>
          <span className="text-slate-500">Porta de Embarque</span>
        </div>

        <div className="space-y-2.5">
          {rows.map((row, rowIdx) => (
            <div key={rowIdx} className="flex items-center justify-between gap-2">
              {seatLayout === 'coach_2_2' ? (
                <>
                  <div className="flex items-center gap-2">
                    {row[0] && renderSeatButton(row[0])}
                    {row[1] && renderSeatButton(row[1])}
                  </div>
                  <div className="w-6 text-center text-[10px] font-semibold text-slate-400 select-none">
                    |
                  </div>
                  <div className="flex items-center gap-2">
                    {row[2] && renderSeatButton(row[2])}
                    {row[3] && renderSeatButton(row[3])}
                  </div>
                </>
              ) : seatLayout === 'coaster_2_1' ? (
                <>
                  <div className="flex items-center gap-2">
                    {row[0] && renderSeatButton(row[0])}
                    {row[1] && renderSeatButton(row[1])}
                  </div>
                  <div className="w-6 text-center text-[10px] font-semibold text-slate-400 select-none">
                    |
                  </div>
                  <div className="flex items-center gap-2">
                    {row[2] && renderSeatButton(row[2])}
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-center gap-2.5 w-full">
                  {row.map((num) => renderSeatButton(num))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
