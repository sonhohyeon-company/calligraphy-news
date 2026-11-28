import type { MetadataRoute } from 'next'
import { indexingAllowed, SITE_URL } from '@/lib/env'
import { robotsRules } from '@/lib/seo/robots'

export default function robots(): MetadataRoute.Robots {
  return robotsRules(indexingAllowed(), SITE_URL)
}
