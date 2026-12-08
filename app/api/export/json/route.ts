import type { NextRequest } from 'next/server'
import { exportFile } from '../handler'

export const GET = (request: NextRequest) => exportFile(request, 'json')
