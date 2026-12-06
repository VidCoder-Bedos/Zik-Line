#include "ai/Orchestrator.h"
namespace nova {
AiResponse Orchestrator::handle(const AiRequest& req) const {
  AiResponse r;
  if(req.required==Permission::Cloud){ r.message="Cloud AI disabled by default. Enable explicitly in settings."; return r; }
  if(!req.userApproved){ r.message="Preview required: no changes applied. Approve to execute."; r.proposedActions={"generate-midi-progression"}; return r; }
  r.allowed=true; r.message="Approved. Proposed actions recorded in history (undoable)."; r.proposedActions={"generate-midi-progression"};
  return r;
}
} // namespace nova
