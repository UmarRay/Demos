/**
 * Where an AI picture service connects. Nothing is connected today: the studio draws the car itself
 * and recolours the customer's photo in the browser. To connect one, write a Renderer that calls the
 * service from the server, read its key from the environment, and pass it to connectRenderer in server.ts.
 * The studio then offers the AI picture, within the monthly limit each company sets.
 */
export interface RenderRequest {
  /** The customer's photo as a data URL. */
  photo: string
  /** What to change, in English: service, film, colour, finish, parts and the company's own instructions. */
  prompt: string
}
export interface Renderer { name: string; render(r: RenderRequest): Promise<{ image: string }> }

let current: Renderer | null = null
export const connectRenderer = (r: Renderer | null) => { current = r }
export const renderer = () => current
