import { GET as getWishlist } from "../me/route"
import { POST as addWishlistItem } from "../me/items/route"
import { DELETE as deleteWishlistItem } from "../me/items/[id]/route"
import { WISHLIST_MODULE } from "../../../../modules/wishlist"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"

describe("Store Wishlist API Routes", () => {
  let mockWishlistService: any
  let mockProductService: any
  let mockQuery: any
  let mockRes: any
  let responseData: { statusCode?: number; jsonBody?: any }

  beforeEach(() => {
    responseData = {}

    mockWishlistService = {
      listWishlists: jest.fn(),
      createWishlists: jest.fn(),
      createWishlistItems: jest.fn(),
      deleteWishlistItems: jest.fn(),
    }

    mockProductService = {
      retrieveProduct: jest.fn(),
      listProducts: jest.fn(),
    }

    mockQuery = {
      graph: jest.fn().mockResolvedValue({
        data: [{ id: "prod_1", title: "Watch 1" }],
      }),
    }

    mockRes = {
      status: jest.fn((code: number) => {
        responseData.statusCode = code
        return mockRes
      }),
      json: jest.fn((body: any) => {
        responseData.jsonBody = body
        return mockRes
      }),
    }
  })

  function createMockReq(actorId?: string, params: any = {}, body: any = {}) {
    return {
      params,
      body,
      auth_context: actorId ? { actor_id: actorId } : undefined,
      scope: {
        resolve: jest.fn((key: string) => {
          if (key === WISHLIST_MODULE) return mockWishlistService
          if (key === Modules.PRODUCT) return mockProductService
          if (key === ContainerRegistrationKeys.QUERY) return mockQuery
          return null
        }),
      },
    } as any
  }

  describe("GET /store/wishlists/me", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const req = createMockReq(undefined)
      await getWishlist(req, mockRes)

      expect(mockRes.status).toHaveBeenCalledWith(401)
      expect(responseData.jsonBody).toEqual({ message: "Unauthorized customer" })
    })

    it("retrieves or auto-creates wishlist for authenticated customer", async () => {
      const req = createMockReq("cus_123")
      mockWishlistService.listWishlists.mockResolvedValueOnce([])
      mockWishlistService.createWishlists.mockResolvedValueOnce({
        id: "wish_123",
        customer_id: "cus_123",
      })

      await getWishlist(req, mockRes)

      expect(mockWishlistService.createWishlists).toHaveBeenCalledWith({
        customer_id: "cus_123",
      })
      expect(responseData.jsonBody.wishlist).toBeDefined()
    })
  })

  describe("POST /store/wishlists/me/items", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const req = createMockReq(undefined, {}, { product_id: "prod_1" })
      await addWishlistItem(req, mockRes)

      expect(mockRes.status).toHaveBeenCalledWith(401)
    })

    it("rejects missing product_id with 400", async () => {
      const req = createMockReq("cus_123", {}, {})
      await addWishlistItem(req, mockRes)

      expect(mockRes.status).toHaveBeenCalledWith(400)
    })

    it("rejects non-existent product with 404", async () => {
      const req = createMockReq("cus_123", {}, { product_id: "prod_invalid" })
      mockQuery.graph.mockResolvedValueOnce({ data: [] })

      await addWishlistItem(req, mockRes)

      expect(mockRes.status).toHaveBeenCalledWith(404)
      expect(responseData.jsonBody.message).toContain("not found")
    })

    it("handles duplicate items idempotently", async () => {
      const req = createMockReq("cus_123", {}, { product_id: "prod_1" })
      mockQuery.graph.mockResolvedValueOnce({ data: [{ id: "prod_1" }] })
      mockWishlistService.listWishlists.mockResolvedValue([
        {
          id: "wish_123",
          customer_id: "cus_123",
          items: [{ id: "item_1", product_id: "prod_1" }],
        },
      ])

      await addWishlistItem(req, mockRes)

      // Should not create duplicate
      expect(mockWishlistService.createWishlistItems).not.toHaveBeenCalled()
      expect(responseData.jsonBody.wishlist).toBeDefined()
    })
  })

  describe("DELETE /store/wishlists/me/items/:id", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const req = createMockReq(undefined, { id: "item_1" })
      await deleteWishlistItem(req, mockRes)

      expect(mockRes.status).toHaveBeenCalledWith(401)
    })

    it("only deletes item if it belongs to customer wishlist", async () => {
      const req = createMockReq("cus_123", { id: "item_foreign" })
      mockWishlistService.listWishlists.mockResolvedValue([
        {
          id: "wish_123",
          customer_id: "cus_123",
          items: [{ id: "item_own", product_id: "prod_own" }],
        },
      ])

      await deleteWishlistItem(req, mockRes)

      // item_foreign is not in customer's wishlist items, so delete should not be called
      expect(mockWishlistService.deleteWishlistItems).not.toHaveBeenCalled()
    })
  })
})
