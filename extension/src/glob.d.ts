declare module "color-rgba" {
  export default function rgba(
    color: string | number | (string | number)[]
  ): [number, number, number, number] | [];
}