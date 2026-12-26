import { demo } from '../mocks/account'

const key = 'probita.demo'
export const auth = {
  active: () => sessionStorage.getItem(key) === '1',
  login(email: string, password: string) {
    if (email.toLowerCase() !== demo.email || password !== demo.password) return false
    sessionStorage.setItem(key, '1')
    return true
  },
  logout: () => sessionStorage.removeItem(key),
}
