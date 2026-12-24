import { Link } from 'react-router-dom';
import { FolderKanban, Settings, Megaphone, ShieldCheck, Eye, Palette, UserRound, Clapperboard, Flag, MessageCircle, PanelTop } from 'lucide-react';

const Admin = () => {
  return (
    <div>
      <h2 className="text-2xl font-bold mb-8">Admin Dashboard</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Link to="/admin/projects" className="glass p-6 rounded-lg hover:border-neon-cyan border border-transparent transition-colors flex items-start gap-4">
          <FolderKanban className="w-8 h-8 text-neon-cyan shrink-0 mt-1" />
          <div>
            <h3 className="text-xl font-bold mb-2">Manage Projects</h3>
            <p className="text-muted-foreground">Add, edit, or remove projects, and add AI ads to each one</p>
          </div>
        </Link>
        
        <Link to="/admin/promotions" className="glass p-6 rounded-lg hover:border-neon-cyan border border-transparent transition-colors flex items-start gap-4">
          <Megaphone className="w-8 h-8 text-neon-cyan shrink-0 mt-1" />
          <div>
            <h3 className="text-xl font-bold mb-2">Manage Promotions</h3>
            <p className="text-muted-foreground">Create and manage promotional banners for your portfolio</p>
          </div>
        </Link>

        <Link to="/admin/visibility" className="glass p-6 rounded-lg hover:border-neon-cyan border border-transparent transition-colors flex items-start gap-4">
          <Eye className="w-8 h-8 text-neon-cyan shrink-0 mt-1" />
          <div>
            <h3 className="text-xl font-bold mb-2">Show or Hide</h3>
            <p className="text-muted-foreground">Switch every feature of your site on or off in one place</p>
          </div>
        </Link>

        <Link to="/admin/themes" className="glass p-6 rounded-lg hover:border-neon-cyan border border-transparent transition-colors flex items-start gap-4">
          <Palette className="w-8 h-8 text-neon-cyan shrink-0 mt-1" />
          <div>
            <h3 className="text-xl font-bold mb-2">Themes</h3>
            <p className="text-muted-foreground">Light gold or dark, 3D background and card size</p>
          </div>
        </Link>

        <Link to="/admin/avatar" className="glass p-6 rounded-lg hover:border-neon-cyan border border-transparent transition-colors flex items-start gap-4">
          <UserRound className="w-8 h-8 text-neon-cyan shrink-0 mt-1" />
          <div>
            <h3 className="text-xl font-bold mb-2">Avatar</h3>
            <p className="text-muted-foreground">Your intro: avatars, script, voice, clips and timing</p>
          </div>
        </Link>

        <Link to="/admin/flag" className="glass p-6 rounded-lg hover:border-neon-cyan border border-transparent transition-colors flex items-start gap-4">
          <Flag className="w-8 h-8 text-neon-cyan shrink-0 mt-1" />
          <div>
            <h3 className="text-xl font-bold mb-2">Flag</h3>
            <p className="text-muted-foreground">Services, numbers, promotions, pictures and videos on your home page flag</p>
          </div>
        </Link>

        <Link to="/admin/about-box" className="glass p-6 rounded-lg hover:border-neon-cyan border border-transparent transition-colors flex items-start gap-4">
          <PanelTop className="w-8 h-8 text-neon-cyan shrink-0 mt-1" />
          <div>
            <h3 className="text-xl font-bold mb-2">About box</h3>
            <p className="text-muted-foreground">Flag, AI Core box, picture or video in the About section, for phone and laptop</p>
          </div>
        </Link>

        <Link to="/admin/assistant" className="glass p-6 rounded-lg hover:border-neon-cyan border border-transparent transition-colors flex items-start gap-4">
          <MessageCircle className="w-8 h-8 text-neon-cyan shrink-0 mt-1" />
          <div>
            <h3 className="text-xl font-bold mb-2">Assistant</h3>
            <p className="text-muted-foreground">The I logo chat: greeting, your own answers and messages</p>
          </div>
        </Link>

        <Link to="/admin/ai-content" className="glass p-6 rounded-lg hover:border-neon-cyan border border-transparent transition-colors flex items-start gap-4">
          <Clapperboard className="w-8 h-8 text-neon-cyan shrink-0 mt-1" />
          <div>
            <h3 className="text-xl font-bold mb-2">Video Content</h3>
            <p className="text-muted-foreground">Upload your looping videos and name their page and button</p>
          </div>
        </Link>

        <Link to="/admin/client-access" className="glass p-6 rounded-lg hover:border-neon-cyan border border-neon-cyan/20 transition-colors flex items-start gap-4">
          <ShieldCheck className="w-8 h-8 text-neon-cyan shrink-0 mt-1" />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-bold mb-2">Client Sites & Access</h3>
              <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-neon-cyan/20 text-neon-cyan">Primary</span>
            </div>
            <p className="text-muted-foreground">Control client-site owners, staff roles, and restricted project access</p>
          </div>
        </Link>

        <Link to="/admin/settings" className="glass p-6 rounded-lg hover:border-neon-cyan border border-transparent transition-colors flex items-start gap-4">
          <Settings className="w-8 h-8 text-neon-cyan shrink-0 mt-1" />
          <div>
            <h3 className="text-xl font-bold mb-2">Account Settings</h3>
            <p className="text-muted-foreground">Update your admin email and password</p>
          </div>
        </Link>
      </div>
    </div>
  );
};

export default Admin;
