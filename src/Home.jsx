import AIAgent from "./AiAgent";
export default function Home() {
  return (
    <main className="flex items-center justify-center min-h-screen bg-background">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold tracking-tight">Welcome to AI Agent</h1>
        <p className="text-lg text-muted-foreground">Click the button in the bottom right to start chatting</p>
      </div>
      <AIAgent />
    </main>
  );
}
