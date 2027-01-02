// engine/street.js — who is off the street (S17, D108/Q245). The one home of that.
//
// In a house (S09) or in a compound (S17) he keeps the street cell he went in from as his x and y, and does not stand
// there: no rule of the street finds him on it, and nothing in the street is in his reach. A rule that reads his x and y
// asks here first. A leaf, so that everybody can; `test/off_the_street.test.js` finds whoever does not.

export const isOffTheStreet = (agent) => agent.insideBuildingId >= 0 || agent.insideAreaId >= 0;

// Why an order that needs the street is refused, or null. It says where he is himself and nothing of what is out there.
export const indoorsRefusal = (agent) => (agent.insideBuildingId >= 0 ? "agent_inside_building" : agent.insideAreaId >= 0 ? "agent_inside_area" : null);
