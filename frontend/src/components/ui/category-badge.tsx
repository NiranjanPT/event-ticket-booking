import type { ComponentType, SVGProps } from 'react'
import type { Category } from '../../api/types'
import { CATEGORY_LABELS } from '../../lib/categories'
import { MaskIcon, MicIcon, MusicIcon, TrophyIcon } from './icons'

const STYLES: Record<Category, { className: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }> = {
  concert: { className: 'bg-violet-50 text-violet-700 ring-violet-200', Icon: MusicIcon },
  conference: { className: 'bg-sky-50 text-sky-700 ring-sky-200', Icon: MicIcon },
  sports: { className: 'bg-emerald-50 text-emerald-700 ring-emerald-200', Icon: TrophyIcon },
  theatre: { className: 'bg-amber-50 text-amber-800 ring-amber-200', Icon: MaskIcon },
}

export function CategoryBadge({ category }: { category: Category }) {
  const { className, Icon } = STYLES[category]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${className}`}>
      <Icon className="h-3.5 w-3.5" />
      {CATEGORY_LABELS[category]}
    </span>
  )
}
