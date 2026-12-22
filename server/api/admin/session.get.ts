import { isAdminAuthenticated } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const authenticated = await isAdminAuthenticated(event)
  return { authenticated }
})
