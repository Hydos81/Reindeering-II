import { sqliteRepo } from "../src/lib/db/sqlite";

const MENU: Array<{ name: string; items: Array<{ name: string; description: string }> }> = [
  {
    name: "Cà phê",
    items: [
      { name: "Cà phê sữa đá", description: "Robusta đậm vị, sữa đặc và đá mát lạnh." },
      { name: "Bạc xỉu", description: "Nhiều sữa, cà phê vừa phải, dễ uống." },
      { name: "Cà phê đen đá", description: "Cà phê nguyên chất, hậu vị đậm." },
      { name: "Americano", description: "Espresso pha loãng, thanh vị và tỉnh táo." },
    ],
  },
  {
    name: "Trà & thanh mát",
    items: [
      { name: "Trà đào cam sả", description: "Trà đào thơm, cam vàng và sả tươi." },
      { name: "Trà sen vàng", description: "Trà oolong, hạt sen và củ sen giòn." },
      { name: "Trà chanh mật ong", description: "Chanh tươi, mật ong và trà lài." },
      { name: "Soda chanh dây", description: "Chanh dây chua ngọt, soda sảng khoái." },
    ],
  },
  {
    name: "Đá xay & sữa",
    items: [
      { name: "Cà phê đá xay", description: "Cà phê, sữa và kem tươi xay mịn." },
      { name: "Matcha đá xay", description: "Matcha Nhật, sữa tươi và đá xay." },
      {
        name: "Sữa tươi trân châu đường đen",
        description: "Sữa tươi, trân châu mềm và đường đen.",
      },
      { name: "Cacao sữa đá", description: "Cacao Hà Lan, sữa tươi và đá." },
    ],
  },
  {
    name: "Nước suối & trái cây",
    items: [
      { name: "Nước suối", description: "Chai nước suối mát lạnh." },
      { name: "Nước cam tươi", description: "Cam vắt nguyên chất, thêm chút mật ong." },
      { name: "Sinh tố xoài", description: "Xoài chín, sữa chua và sữa tươi." },
    ],
  },
];

const DEMO_TICKET_COUNT = 20;
const DEMO_CHECKED_IN = 10;

async function main() {
  const categories = await sqliteRepo.listCategoriesWithItems(true);

  if (categories.length > 0) {
    console.log("Menu đã có dữ liệu, bỏ qua bước tạo menu mẫu.");
  } else {
    for (let groupIndex = 0; groupIndex < MENU.length; groupIndex += 1) {
      const group = MENU[groupIndex];
      const category = await sqliteRepo.createCategory({
        name: group.name,
        sortOrder: groupIndex + 1,
      });
      for (let itemIndex = 0; itemIndex < group.items.length; itemIndex += 1) {
        const item = group.items[itemIndex];
        await sqliteRepo.createMenuItem({
          categoryId: category.id,
          name: item.name,
          description: item.description,
          sortOrder: itemIndex + 1,
        });
      }
    }
    console.log(`Đã tạo menu mẫu: ${MENU.length} nhóm món.`);
  }

  const list = await sqliteRepo.listTickets({ page: 1, pageSize: 500 });
  if (list.total === 0) {
    const tickets = await sqliteRepo.generateTickets(DEMO_TICKET_COUNT);
    for (const ticket of tickets.slice(0, DEMO_CHECKED_IN)) {
      await sqliteRepo.setTicketCheckIn(ticket.id, true);
    }
    console.log(
      `Đã tạo ${tickets.length} vé demo, check-in ${Math.min(DEMO_CHECKED_IN, tickets.length)} vé.`,
    );
  } else {
    console.log("Đã có vé, bỏ qua bước tạo vé demo.");
  }
  const stats = await sqliteRepo.getStats();
  console.log(
    `Hoàn tất. Tổng vé: ${stats.totalTickets} · đã check-in: ${stats.checkedIn} · đã đặt nước: ${stats.ordered}.`,
  );
}

main().catch((error) => {
  console.error("Không seed được dữ liệu:", error);
  process.exitCode = 1;
});
