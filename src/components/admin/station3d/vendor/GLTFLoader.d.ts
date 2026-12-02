export class GLTFLoader {
  loadAsync(url: string): Promise<{ scene: any; scenes: any[]; animations: any[] }>;
}
