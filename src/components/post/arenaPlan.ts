export const tensors = [
  { name: 'A', defined: 0, uses: [1], bytes: 20, color: 'var(--c1t)' },
  { name: 'B', defined: 1, uses: [2, 4], bytes: 12, color: 'var(--c2t)' },
  { name: 'C', defined: 2, uses: [3], bytes: 36, color: 'var(--c3t)' },
  { name: 'D', defined: 3, uses: [4], bytes: 20, color: 'var(--unk)' },
  { name: 'E', defined: 4, uses: [5], bytes: 40, color: 'var(--inf)' },
];

export const alignment = 16;
export const opCount = 1 + Math.max(...tensors.flatMap(t => t.uses));

type Tensor = typeof tensors[number];
type Slot = { tensor: Tensor; offset: number; bytes: number };

type Frame = {
  op: number;
  tensor: Tensor;
  detail: string;
} & (
  | { pass: 'trace'; lastSeen: Record<string, number> }
  | { pass: 'pack'; slots: Slot[]; capacity: number; candidate: Slot; placed: boolean }
);

function planFrames() {
  const frames: Frame[] = [];
  const lastSeen: Record<string, number> = {};

  for (let op = 0; op < opCount; op++) {
    const reads = tensors.filter(t => t.uses.includes(op));
    const writes = tensors.filter(t => t.defined === op);
    for (const tensor of [...reads, ...writes]) {
      lastSeen[tensor.name] = op;
      const detail = tensor.defined === op
        ? `Op ${op} defines ${tensor.name}, a tensor of ${tensor.bytes / 4} floats (${tensor.bytes} bytes).`
        : `Op ${op} reads ${tensor.name}. Its live range now runs from op ${tensor.defined} through op ${op}.`;
      frames.push({ pass: 'trace', tensor, op, lastSeen: { ...lastSeen }, detail });
    }
  }

  let capacity = 0;
  let slots: Slot[] = [];
  const ordered = [...tensors].sort((a, b) => a.defined - b.defined || b.bytes - a.bytes);
  for (const tensor of ordered) {
    const op = tensor.defined;
    // A final use at this op still needs its slot while the output is written.
    slots = slots.filter(slot => lastSeen[slot.tensor.name] >= op);
    slots.sort((a, b) => a.offset - b.offset);
    const bytes = Math.ceil(tensor.bytes / alignment) * alignment;
    let offset = 0;

    function record(detail: string, placed = false) {
      frames.push({
        pass: 'pack', tensor, op, slots: [...slots], capacity,
        candidate: { tensor, bytes, offset }, placed, detail,
      });
    }

    // Adjacent free slots appear as one gap between the surviving allocations.
    for (const boundary of [...slots, { offset: capacity, bytes: 0 }]) {
      const gap = boundary.offset - offset;
      if (gap > 0) {
        record(`${tensor.name} needs ${bytes} aligned bytes. The gap at byte ${offset} has ${gap} bytes. ${gap >= bytes ? 'It fits.' : 'Keep looking.'}`);
        if (gap >= bytes) break;
      }
      offset = boundary.offset + boundary.bytes;
    }
    if (offset === capacity) {
      record(`Append ${tensor.name} at byte ${offset}. Grow the arena from ${capacity} to ${offset + bytes} bytes.`);
      capacity += bytes;
    }
    slots.push({ tensor, offset, bytes });
    record(`${tensor.name} = arena.as_mut_ptr().add(${offset / 4}) · byte offset ${offset} · ${tensor.bytes} B + ${bytes - tensor.bytes} B padding`, true);
  }
  return { frames, capacity };
}

export const { frames, capacity } = planFrames();
