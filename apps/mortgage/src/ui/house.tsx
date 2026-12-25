import { useId } from 'react'

/** A house that fills from the ground up with the share its owner has already paid for. */
export function House({ share, label }: { share: number; label: string }) {
  const id = useId()
  const y = 214 - 190 * Math.min(1, Math.max(0, share))
  const shape = 'M130 24 238 104V214H22V104z'
  return <svg className="house" viewBox="0 0 260 226" role="img" aria-label={label}><defs><clipPath id={id}><path d={shape} /></clipPath></defs>
    <path className="wall" d={shape} /><rect className="owned" x="0" y={y} width="260" height="226" clipPath={`url(#${id})`} />
    <path className="glass" d="M52 122h42v36H52zM166 122h42v36h-42zM112 62h36v28h-36z" /><path className="door" d="M112 146h36v68h-36z" /><circle className="knob" cx="141" cy="182" r="2.500" />
    <path className="edge" d={shape} /><path className="edge" d="M6 116 130 24 254 116M6 214h248" /></svg>
}
